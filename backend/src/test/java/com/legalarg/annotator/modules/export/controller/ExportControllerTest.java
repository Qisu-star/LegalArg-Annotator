package com.legalarg.annotator.modules.export.controller;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.legalarg.annotator.common.api.GlobalExceptionHandler;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.export.application.ExportDownload;
import com.legalarg.annotator.modules.export.application.ExportService;
import com.legalarg.annotator.modules.export.dto.CreateExportRequest;
import com.legalarg.annotator.modules.export.dto.DiagramAssetUploadView;
import com.legalarg.annotator.modules.export.dto.DiagramAssetView;
import com.legalarg.annotator.modules.export.dto.ExportRecordView;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class ExportControllerTest {

    private static final CurrentUser PARTICIPANT =
            new CurrentUser("U1", "user01", "normal", List.of());

    private final ExportService exportService = mock(ExportService.class);
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new ExportController(exportService))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
        SecurityContextHolder.getContext()
                .setAuthentication(new UsernamePasswordAuthenticationToken(PARTICIPANT, null, List.of()));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("012 参与者导出记录列表返回元数据")
    void listReturnsExportRecords() throws Exception {
        when(exportService.list("T1", PARTICIPANT)).thenReturn(List.of(recordView()));

        mockMvc.perform(get("/tasks/T1/exports"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value("E1"))
                .andExpect(jsonPath("$[0].format").value("JSON"))
                .andExpect(jsonPath("$[0].status").value("completed"))
                .andExpect(jsonPath("$[0].downloadable").value(true));
    }

    @Test
    @DisplayName("012 创建导出请求解析请求体并返回 202")
    void createParsesRequestAndReturnsAccepted() throws Exception {
        when(exportService.create(eq("T1"), any(CreateExportRequest.class), eq(PARTICIPANT)))
                .thenReturn(recordView());
        ArgumentCaptor<CreateExportRequest> captor = ArgumentCaptor.forClass(CreateExportRequest.class);

        mockMvc.perform(post("/tasks/T1/exports")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"format\":\"JSON\",\"fileName\":\"最终结果\",\"requestId\":\"req-export\"}"))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.id").value("E1"))
                .andExpect(jsonPath("$.status").value("completed"));

        verify(exportService).create(eq("T1"), captor.capture(), eq(PARTICIPANT));
        CreateExportRequest request = captor.getValue();
        assertEquals("JSON", request.getFormat());
        assertEquals("最终结果", request.getFileName());
        assertEquals("req-export", request.getRequestId());
    }

    @Test
    @DisplayName("012 下载响应使用附件头、文件类型与内容长度")
    void downloadSetsAttachmentHeaders() throws Exception {
        byte[] bytes = "{}".getBytes();
        when(exportService.download("E1", PARTICIPANT))
                .thenReturn(new ExportDownload("结果.json", "application/json", bytes.length, bytes));

        mockMvc.perform(get("/exports/E1/download"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, containsString("attachment")))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, containsString("filename")))
                .andExpect(header().longValue(HttpHeaders.CONTENT_LENGTH, bytes.length))
                .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                .andExpect(content().bytes(bytes));
    }

    @Test
    @DisplayName("012 图示上传接口绑定 multipart 文件并返回 201")
    void uploadDiagramAssetsBindsFiles() throws Exception {
        when(exportService.uploadDiagramAssets(eq("T1"), eq("PNG"), anyList(), eq(PARTICIPANT)))
                .thenReturn(new DiagramAssetUploadView(
                        "UP1", "T1", "PNG",
                        List.of(new DiagramAssetView("A1", "diagram.png", "image/png", 3)),
                        "2027-01-02T10:30:00"));
        MockMultipartFile file = new MockMultipartFile(
                "files", "diagram.png", "image/png", new byte[] {1, 2, 3});

        mockMvc.perform(multipart("/tasks/T1/exports/diagram-assets")
                        .file(file)
                        .param("format", "PNG"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.uploadId").value("UP1"))
                .andExpect(jsonPath("$.assets[0].assetId").value("A1"));
    }

    private static ExportRecordView recordView() {
        return new ExportRecordView(
                "E1", "T1", "JSON", "completed", 100, "result.json", "1.2",
                "U1", "标注员", "2027-01-02T10:00:00", "2027-01-02T10:00:01",
                "2027-01-02T10:00:02", null, true);
    }
}

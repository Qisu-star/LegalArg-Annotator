package com.legalarg.annotator.modules.task.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.legalarg.annotator.common.api.GlobalExceptionHandler;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.task.application.DocumentService;
import com.legalarg.annotator.modules.task.dto.DocumentImportResponse;
import com.legalarg.annotator.modules.task.dto.ReasoningExtractionResponse;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class DocumentControllerTest {

    private static final CurrentUser USER =
            new CurrentUser("U00000000000000000000000001", "user01", "normal", List.of());

    private final DocumentService documentService = mock(DocumentService.class);
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new DocumentController(documentService))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
        SecurityContextHolder.getContext()
                .setAuthentication(new UsernamePasswordAuthenticationToken(USER, null, List.of()));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("AC-02 文书导入接口返回抽取结果")
    void importReturnsFullText() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file", "案例.txt", "text/plain", "本院认为，被告违约。".getBytes(StandardCharsets.UTF_8));
        when(documentService.importFile(any(), any())).thenReturn(
                new DocumentImportResponse("案例.txt", "txt", "本院认为，被告违约。", 10));

        mockMvc.perform(multipart("/documents/import").file(file))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fileName").value("案例.txt"))
                .andExpect(jsonPath("$.fullText").value("本院认为，被告违约。"));
    }

    @Test
    @DisplayName("AC-03 裁判理由提取接口返回范围与 warning")
    void extractReasoningReturnsRange() throws Exception {
        when(documentService.extractReasoning(any(), any())).thenReturn(
                new ReasoningExtractionResponse(5, 10, "被告违约。", List.of()));

        mockMvc.perform(post("/documents/extract-reasoning")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullText\":\"本院认为，被告违约。\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.start").value(5))
                .andExpect(jsonPath("$.end").value(10))
                .andExpect(jsonPath("$.text").value("被告违约。"))
                .andExpect(jsonPath("$.warnings").isArray());
    }
}

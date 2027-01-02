package com.legalarg.annotator.modules.adjudication.controller;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.legalarg.annotator.common.api.GlobalExceptionHandler;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.adjudication.application.AdjudicationService;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationActionResponse;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationConfirmRequest;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationConfirmResponse;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationDetailView;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationPendingView;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationRejectRequest;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationStartRequest;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationTransferRequest;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class AdjudicationControllerTest {

    private static final CurrentUser ADJUDICATOR =
            new CurrentUser("U1", "adj", "normal", List.of());

    private final AdjudicationService adjudicationService = mock(AdjudicationService.class);
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new AdjudicationController(adjudicationService))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
        SecurityContextHolder.getContext()
                .setAuthentication(new UsernamePasswordAuthenticationToken(ADJUDICATOR, null, List.of()));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("010 待裁定接口按阶段/文书返回提交汇总与默认基底")
    void pendingUsesQueryParameters() throws Exception {
        when(adjudicationService.pending("T1", "D1", "cutting", ADJUDICATOR))
                .thenReturn(new AdjudicationPendingView(
                        "T1", "D1", new com.legalarg.annotator.modules.annotation.dto.WorkbenchDocument(
                                "D1", "文书一", "甲乙丙丁", 0, 4),
                        "cutting", "pending_adjudication", List.of(), null, "B1",
                        List.of(), null, List.of(), List.of(), List.of()));

        mockMvc.perform(get("/adjudications/pending")
                        .param("taskId", "T1")
                        .param("docId", "D1")
                        .param("stage", "cutting"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.taskId").value("T1"))
                .andExpect(jsonPath("$.stage").value("cutting"))
                .andExpect(jsonPath("$.stageStatus").value("pending_adjudication"))
                .andExpect(jsonPath("$.defaultBaseVersionId").value("B1"))
                .andExpect(jsonPath("$.document.fullText").value("甲乙丙丁"))
                .andExpect(jsonPath("$.document.reasoningEnd").value(4));
    }

    @Test
    @DisplayName("010 开始裁定接口解析任务/阶段/requestId/baseVersionId 并返回草稿")
    void startParsesRequest() throws Exception {
        when(adjudicationService.start(any(AdjudicationStartRequest.class), eq(ADJUDICATOR)))
                .thenReturn(emptyDetail());
        ArgumentCaptor<AdjudicationStartRequest> captor =
                ArgumentCaptor.forClass(AdjudicationStartRequest.class);

        mockMvc.perform(post("/adjudications/start")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"taskId\":\"T1\",\"docId\":\"D1\",\"stage\":\"element\","
                                + "\"requestId\":\"req-start\",\"baseVersionId\":\"B1\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("A1"))
                .andExpect(jsonPath("$.status").value("draft"))
                .andExpect(jsonPath("$.stageStatus").value("adjudicating"));

        verify(adjudicationService).start(captor.capture(), eq(ADJUDICATOR));
        AdjudicationStartRequest request = captor.getValue();
        assertEquals("T1", request.getTaskId());
        assertEquals("D1", request.getDocId());
        assertEquals("element", request.getStage());
        assertEquals("req-start", request.getRequestId());
        assertEquals("B1", request.getBaseVersionId());
        assertTrue(!request.hasUnknownFields());
    }

    @Test
    @DisplayName("010 确认接口解析 requestId 并返回下一阶段")
    void confirmParsesRequestId() throws Exception {
        when(adjudicationService.confirm(eq("A1"), any(AdjudicationConfirmRequest.class), eq(ADJUDICATOR)))
                .thenReturn(new AdjudicationConfirmResponse(
                        "A1", "A1", "confirmed", "element", "2027-01-02T10:00:00"));
        ArgumentCaptor<AdjudicationConfirmRequest> captor =
                ArgumentCaptor.forClass(AdjudicationConfirmRequest.class);

        mockMvc.perform(post("/adjudications/A1/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"req-confirm\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.adjudicationVersionId").value("A1"))
                .andExpect(jsonPath("$.status").value("confirmed"))
                .andExpect(jsonPath("$.nextStage").value("element"));

        verify(adjudicationService).confirm(eq("A1"), captor.capture(), eq(ADJUDICATOR));
        assertEquals("req-confirm", captor.getValue().getRequestId());
    }

    @Test
    @DisplayName("011 打回接口解析批注并返回批注标识")
    void rejectParsesCommentTargets() throws Exception {
        when(adjudicationService.reject(eq("A1"), any(AdjudicationRejectRequest.class), eq(ADJUDICATOR)))
                .thenReturn(new AdjudicationActionResponse(
                        "A1", "rejected", "annotating", "2027-01-02T10:01:00",
                        null, null, List.of("C1")));
        ArgumentCaptor<AdjudicationRejectRequest> captor =
                ArgumentCaptor.forClass(AdjudicationRejectRequest.class);

        mockMvc.perform(post("/adjudications/A1/reject")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"comments\":[{\"targetType\":\"diffItem\","
                                + "\"targetRef\":\"boundary:2\",\"text\":\"请说明拆分依据\"}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("rejected"))
                .andExpect(jsonPath("$.commentIds[0]").value("C1"));

        verify(adjudicationService).reject(eq("A1"), captor.capture(), eq(ADJUDICATOR));
        AdjudicationRejectRequest request = captor.getValue();
        assertEquals(1, request.getComments().size());
        assertEquals("diffItem", request.getComments().get(0).getTargetType());
        assertEquals("boundary:2", request.getComments().get(0).getTargetRef());
        assertEquals("请说明拆分依据", request.getComments().get(0).getText());
    }

    @Test
    @DisplayName("011 取消接口无需请求体并返回回退状态")
    void cancelWorksWithoutRequestBody() throws Exception {
        when(adjudicationService.cancel("A1", ADJUDICATOR))
                .thenReturn(new AdjudicationActionResponse(
                        "A1", "cancelled", "annotating", "2027-01-02T10:02:00",
                        null, null, List.of()));

        mockMvc.perform(post("/adjudications/A1/cancel"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("cancelled"))
                .andExpect(jsonPath("$.stageStatus").value("annotating"));
    }

    @Test
    @DisplayName("011 移交接口解析专家标识")
    void transferParsesExpertId() throws Exception {
        when(adjudicationService.transfer(eq("A1"), any(AdjudicationTransferRequest.class), eq(ADJUDICATOR)))
                .thenReturn(new AdjudicationActionResponse(
                        "A1", "draft", "adjudicating", null,
                        "E1", "2027-01-02T10:03:00", List.of()));
        ArgumentCaptor<AdjudicationTransferRequest> captor =
                ArgumentCaptor.forClass(AdjudicationTransferRequest.class);

        mockMvc.perform(post("/adjudications/A1/transfer")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"expertId\":\"E1\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.transferredExpertId").value("E1"));

        verify(adjudicationService).transfer(eq("A1"), captor.capture(), eq(ADJUDICATOR));
        assertEquals("E1", captor.getValue().getExpertId());
    }

    private static AdjudicationDetailView emptyDetail() {
        return new AdjudicationDetailView(
                "A1", "T1", "D1", new com.legalarg.annotator.modules.annotation.dto.WorkbenchDocument(
                        "D1", "文书一", "甲乙丙丁", 0, 4),
                "element", "draft", "adjudicating",
                "B1", "U1", "裁定者",
                List.of(new com.legalarg.annotator.modules.adjudication.dto.AdjudicationExpertView("E1", "专家")),
                null, null, null, "2027-01-02T10:00:00",
                null, null, List.of(), null, List.of(), List.of(), List.of(),
                null, null, null, null, List.of());
    }
}

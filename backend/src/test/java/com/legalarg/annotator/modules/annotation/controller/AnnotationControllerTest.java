package com.legalarg.annotator.modules.annotation.controller;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.api.GlobalExceptionHandler;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.annotation.application.AnnotationService;
import com.legalarg.annotator.modules.annotation.application.ElementAnnotationService;
import com.legalarg.annotator.modules.annotation.application.RelationAnnotationService;
import com.legalarg.annotator.modules.annotation.dto.AnnotationDraftView;
import com.legalarg.annotator.modules.annotation.dto.AnnotationMineResponse;
import com.legalarg.annotator.modules.annotation.dto.AnnotationSubmitResponse;
import com.legalarg.annotator.modules.annotation.dto.WorkbenchDocument;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class AnnotationControllerTest {

    private static final CurrentUser USER =
            new CurrentUser("U1", "user01", "normal", List.of());

    private final AnnotationService annotationService = mock(AnnotationService.class);
    private final ElementAnnotationService elementService = mock(ElementAnnotationService.class);
    private final RelationAnnotationService relationService = mock(RelationAnnotationService.class);
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new AnnotationController(
                        annotationService, elementService, relationService, new com.fasterxml.jackson.databind.ObjectMapper()))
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
    @DisplayName("AC-01 读取本人标注状态接口")
    void getMine() throws Exception {
        when(annotationService.getMyState(any(), any(), any(), any())).thenReturn(new AnnotationMineResponse(
                "T1", "D1", "cutting", "annotating", false, true,
                new WorkbenchDocument("D1", "文书", "理由文本", 0, 4),
                null, null));

        mockMvc.perform(get("/annotations/T1/D1/cutting/mine"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stage").value("cutting"))
                .andExpect(jsonPath("$.writable").value(true))
                .andExpect(jsonPath("$.draft").value(nullValue()));
    }

    @Test
    @DisplayName("AC-02 保存草稿接口")
    void saveDraft() throws Exception {
        when(annotationService.saveDraft(any(), any(), any(), any(), any()))
                .thenReturn(new AnnotationDraftView(
                        List.of(new com.legalarg.annotator.modules.annotation.dto.CuttingUnitView(0, 2)),
                        "2026-12-31T14:00:00"));

        mockMvc.perform(put("/annotations/T1/D1/cutting/draft")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"units\":[{\"start\":0,\"end\":2}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.units[0].start").value(0));
    }

    @Test
    @DisplayName("AC-04/AC-07 提交接口与锁定错误映射")
    void submitAndLockedError() throws Exception {
        when(annotationService.submit(any(), any(), any(), any(), any()))
                .thenReturn(new AnnotationSubmitResponse("V1", "pending_adjudication", "2026-12-31T14:00:00"));

        mockMvc.perform(post("/annotations/T1/D1/cutting/submit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"REQ1\",\"units\":[{\"start\":0,\"end\":4}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.versionId").value("V1"))
                .andExpect(jsonPath("$.stageStatus").value("pending_adjudication"));

        when(annotationService.submit(any(), any(), any(), any(), any()))
                .thenThrow(new ApiException(HttpStatus.CONFLICT, "STAGE_LOCKED", "阶段已锁定"));
        mockMvc.perform(post("/annotations/T1/D1/cutting/submit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"REQ2\",\"units\":[{\"start\":0,\"end\":4}]}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STAGE_LOCKED"));
    }
}

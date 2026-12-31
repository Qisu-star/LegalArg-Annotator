package com.legalarg.annotator.modules.guide.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.legalarg.annotator.common.api.GlobalExceptionHandler;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.guide.application.GuideService;
import com.legalarg.annotator.modules.guide.dto.ExtractGuideResponse;
import com.legalarg.annotator.modules.guide.dto.GuideDetail;
import com.legalarg.annotator.modules.guide.dto.GuideSummary;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.validation.beanvalidation.LocalValidatorFactoryBean;

class GuideControllerTest {

    private static final CurrentUser ADMIN = new CurrentUser("id-admin", "admin", "admin", List.of());

    private final GuideService service = mock(GuideService.class);
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        LocalValidatorFactoryBean validator = new LocalValidatorFactoryBean();
        validator.afterPropertiesSet();
        mockMvc = MockMvcBuilders.standaloneSetup(new GuideController(service))
                .setValidator(validator)
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
        SecurityContextHolder.getContext()
                .setAuthentication(new UsernamePasswordAuthenticationToken(ADMIN, null, List.of()));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("AC-01 提取接口 HTTP 映射")
    void extractMapsToService() throws Exception {
        when(service.extract(any(), any())).thenReturn(new ExtractGuideResponse(List.of("命题要素")));

        mockMvc.perform(post("/guides/extract")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"包含命题要素\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tags[0]").value("命题要素"));
    }

    @Test
    @DisplayName("AC-02 发布接口返回 201")
    void publishReturns201() throws Exception {
        GuideDetail detail = new GuideDetail(
                "01J0000000000000000000000002", "n", "v1", false, "admin",
                "2026-01-01T00:00:00", "sum", "content", List.of("t"));
        when(service.publish(any(), any())).thenReturn(detail);

        mockMvc.perform(post("/guides")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"n\",\"version\":\"v1\",\"content\":\"c\",\"tags\":[\"t\"]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value("01J0000000000000000000000002"));
    }

    @Test
    @DisplayName("AC-04 列表接口返回数组")
    void listGuidesReturnsArray() throws Exception {
        when(service.listGuides()).thenReturn(List.of(new GuideSummary(
                "01J0000000000000000000000002", "n", "v1", false, "admin", "2026-01-01T00:00:00", "sum")));

        mockMvc.perform(get("/guides"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("n"));
    }

    @Test
    @DisplayName("AC-04 详情接口返回全文与标签")
    void getGuideReturnsDetail() throws Exception {
        GuideDetail detail = new GuideDetail(
                "01J0000000000000000000000002", "n", "v1", false, "admin",
                "2026-01-01T00:00:00", "sum", "content", List.of("t"));
        when(service.getGuide("01J0000000000000000000000002")).thenReturn(detail);

        mockMvc.perform(get("/guides/01J0000000000000000000000002"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").value("content"))
                .andExpect(jsonPath("$.tags[0]").value("t"));
    }

    @Test
    @DisplayName("003 AC-05 指南不存在修改/删除方法（405）")
    void guideWriteMethodsNotAllowed() throws Exception {
        mockMvc.perform(put("/guides/01J0000000000000000000000002")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"x\"}"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"));
    }
}

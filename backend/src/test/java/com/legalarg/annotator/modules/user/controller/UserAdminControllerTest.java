package com.legalarg.annotator.modules.user.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.legalarg.annotator.common.api.GlobalExceptionHandler;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.user.application.UserAdminService;
import com.legalarg.annotator.modules.user.dto.AdminUserSummary;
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

class UserAdminControllerTest {

    private static final CurrentUser ADMIN = new CurrentUser("id-admin", "admin", "admin", List.of());

    private final UserAdminService service = mock(UserAdminService.class);
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new UserAdminController(service))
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
    @DisplayName("AC-01 管理员列表 HTTP 映射且不含敏感字段")
    void listUsersMapsToService() throws Exception {
        AdminUserSummary summary =
                new AdminUserSummary("01J0000000000000000000000001", "user01", null, "normal", List.of(), "2026-01-01T00:00:00");
        when(service.listUsers(any())).thenReturn(List.of(summary));

        mockMvc.perform(get("/users"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].username").value("user01"))
                .andExpect(jsonPath("$[0].passwordHash").doesNotExist());
    }

    @Test
    @DisplayName("AC-03 更新权限位 HTTP 映射")
    void updateTagsMapsToService() throws Exception {
        AdminUserSummary summary =
                new AdminUserSummary("01J0000000000000000000000001", "user01", null, "normal", List.of("teacher"), "2026-01-01T00:00:00");
        when(service.updateTags(any(), any(), any())).thenReturn(summary);

        mockMvc.perform(patch("/users/01J0000000000000000000000001/tags")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"permissions\":[\"teacher\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.permissions[0]").value("teacher"));
    }
}

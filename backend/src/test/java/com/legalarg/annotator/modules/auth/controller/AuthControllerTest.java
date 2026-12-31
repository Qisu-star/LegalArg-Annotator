package com.legalarg.annotator.modules.auth.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.legalarg.annotator.common.api.GlobalExceptionHandler;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.auth.application.AuthService;
import com.legalarg.annotator.modules.auth.dto.AuthSession;
import com.legalarg.annotator.modules.auth.dto.AuthUser;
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

class AuthControllerTest {

    private final AuthService authService = mock(AuthService.class);
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        LocalValidatorFactoryBean validator = new LocalValidatorFactoryBean();
        validator.afterPropertiesSet();
        mockMvc = MockMvcBuilders.standaloneSetup(new AuthController(authService))
                .setValidator(validator)
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("AC-01 注册返回 201 且不含敏感字段")
    void registerReturns201() throws Exception {
        AuthUser user = new AuthUser("01J0000000000000000000000001", "user01", null, "normal", List.of());
        when(authService.register(any())).thenReturn(user);

        mockMvc.perform(post("/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"user01\",\"password\":\"pw123\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value("user01"))
                .andExpect(jsonPath("$.permissions").isArray())
                .andExpect(jsonPath("$.passwordHash").doesNotExist());
    }

    @Test
    @DisplayName("AC-03 登录返回 accessToken 与 user")
    void loginReturnsSession() throws Exception {
        AuthUser user = new AuthUser("01J0000000000000000000000001", "user01", null, "normal", List.of());
        when(authService.login(any())).thenReturn(new AuthSession("tok", user));

        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"user01\",\"password\":\"pw123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").value("tok"))
                .andExpect(jsonPath("$.user.accountType").value("normal"));
    }

    @Test
    @DisplayName("AC-09 缺少字段返回 422")
    void missingFieldReturns422() throws Exception {
        mockMvc.perform(post("/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    @DisplayName("AC-08 退出返回 204 并记录退出动作")
    void logoutReturns204() throws Exception {
        CurrentUser current = new CurrentUser("01J0000000000000000000000001", "user01", "normal", List.of());
        SecurityContextHolder.getContext()
                .setAuthentication(new UsernamePasswordAuthenticationToken(current, null, List.of()));

        mockMvc.perform(post("/auth/logout"))
                .andExpect(status().isNoContent());

        verify(authService).logout(current);
    }
}

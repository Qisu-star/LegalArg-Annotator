package com.legalarg.annotator.modules.user.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.legalarg.annotator.common.api.GlobalExceptionHandler;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.user.application.UserQueryService;
import com.legalarg.annotator.modules.user.dto.AssignableUser;
import com.legalarg.annotator.modules.user.dto.AssignableUserPage;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class UserQueryControllerTest {

    private static final CurrentUser USER =
            new CurrentUser("U00000000000000000000000001", "user01", "normal", List.of());

    private final UserQueryService userQueryService = mock(UserQueryService.class);
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new UserQueryController(userQueryService))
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
    @DisplayName("AC-01 可分配用户接口返回分页字段且不含敏感字段")
    void listsAssignableUsers() throws Exception {
        when(userQueryService.listAssignableUsers(any(), anyInt(), anyInt(), any()))
                .thenReturn(new AssignableUserPage(
                        List.of(new AssignableUser("U1", "user01", "用户一", true)), 1, 1, 20));

        mockMvc.perform(get("/users/assignable").param("q", "user").param("page", "1").param("pageSize", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].username").value("user01"))
                .andExpect(jsonPath("$.items[0].expertEligible").value(true))
                .andExpect(jsonPath("$.items[0].passwordHash").doesNotExist())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.pageSize").value(20));
    }
}

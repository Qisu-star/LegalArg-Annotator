package com.legalarg.annotator.common.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

class JwtAuthenticationFilterTest {

    private final JwtTokenProvider tokenProvider = mock(JwtTokenProvider.class);
    private final CurrentUserLoader currentUserLoader = mock(CurrentUserLoader.class);
    private final JwtAuthenticationFilter filter = new JwtAuthenticationFilter(tokenProvider, currentUserLoader);

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("002 BR-06 认证时按用户 ID 读取数据库中的最新权限位")
    void refreshesCurrentUserFromDatabase() throws Exception {
        when(tokenProvider.parse("token")).thenReturn(
                new CurrentUser("u1", "user01", "normal", List.of("teacher")));
        when(currentUserLoader.load("u1")).thenReturn(
                new CurrentUser("u1", "user01", "normal", List.of("expert")));

        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer token");

        filter.doFilter(request, new MockHttpServletResponse(), new MockFilterChain());

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        CurrentUser principal = (CurrentUser) authentication.getPrincipal();
        assertEquals(List.of("expert"), principal.permissions());
    }

    @Test
    @DisplayName("令牌对应用户不存在时视为未认证")
    void unauthenticatedWhenUserMissing() throws Exception {
        when(tokenProvider.parse("token")).thenReturn(
                new CurrentUser("u1", "user01", "normal", List.of()));
        when(currentUserLoader.load("u1")).thenReturn(null);

        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer token");

        filter.doFilter(request, new MockHttpServletResponse(), new MockFilterChain());

        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    @DisplayName("无 Bearer 令牌不注入认证")
    void ignoresMissingToken() throws Exception {
        filter.doFilter(new MockHttpServletRequest(), new MockHttpServletResponse(), new MockFilterChain());
        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }
}

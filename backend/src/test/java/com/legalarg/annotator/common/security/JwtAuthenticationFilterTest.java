package com.legalarg.annotator.common.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

class JwtAuthenticationFilterTest {

    private final JwtTokenProvider tokenProvider = new JwtTokenProvider(
            "acceptance-test-secret-must-be-at-least-32-bytes", 3600L);

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("AC-03 / BR-06 已签发的旧 token 也必须使用数据库最新权限位")
    void staleTokenPermissionsAreReplacedByDatabaseUser() throws Exception {
        CurrentUser tokenUser = new CurrentUser(
                "01J0000000000000000000000001", "teacher01", "normal", List.of("teacher"));
        String token = tokenProvider.issue(tokenUser);
        CurrentUser latestUser = new CurrentUser(
                "01J0000000000000000000000001", "teacher01", "normal", List.of());
        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(
                tokenProvider, userId -> Optional.of(latestUser));

        filter.doFilter(requestWith(token), new MockHttpServletResponse(), new MockFilterChain());

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        assertNotNull(authentication);
        CurrentUser principal = (CurrentUser) authentication.getPrincipal();
        assertEquals(List.of(), principal.permissions());
        assertEquals("ROLE_NORMAL", authentication.getAuthorities().iterator().next().getAuthority());
    }

    @Test
    @DisplayName("已删除用户的已签发 token 不应继续注入认证")
    void deletedUserTokenDoesNotAuthenticate() throws Exception {
        String token = tokenProvider.issue(new CurrentUser(
                "01J0000000000000000000000002", "user02", "normal", List.of("expert")));
        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(
                tokenProvider, userId -> Optional.empty());

        filter.doFilter(requestWith(token), new MockHttpServletResponse(), new MockFilterChain());

        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    private static MockHttpServletRequest requestWith(String token) {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/users");
        request.addHeader("Authorization", "Bearer " + token);
        return request;
    }
}

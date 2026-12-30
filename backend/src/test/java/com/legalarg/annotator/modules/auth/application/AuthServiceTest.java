package com.legalarg.annotator.modules.auth.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.JwtTokenProvider;
import com.legalarg.annotator.modules.auth.dto.AuthSession;
import com.legalarg.annotator.modules.auth.dto.AuthUser;
import com.legalarg.annotator.modules.auth.dto.LoginRequest;
import com.legalarg.annotator.modules.auth.dto.RegisterRequest;
import com.legalarg.annotator.modules.user.entity.User;
import com.legalarg.annotator.modules.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private JwtTokenProvider tokenProvider;

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(userRepository, passwordEncoder, tokenProvider);
    }

    private User newUser(String username, String accountType, String permissions) {
        User user = new User();
        user.setId("01J0000000000000000000000001");
        user.setUsername(username);
        user.setPasswordHash("hashed");
        user.setAccountType(accountType);
        user.setPermissions(permissions);
        return user;
    }

    @Test
    @DisplayName("AC-01 注册创建普通用户且无权限位")
    void registerCreatesNormalUserWithoutPermissions() {
        when(userRepository.selectCount(any())).thenReturn(0L);
        when(passwordEncoder.encode("pw123")).thenReturn("hashed");

        AuthUser result = authService.register(new RegisterRequest("  user01  ", "pw123"));

        assertNotNull(result.id());
        assertEquals("user01", result.username());
        assertEquals("normal", result.accountType());
        assertTrue(result.permissions().isEmpty());
        verify(userRepository).insert(any(User.class));
    }

    @Test
    @DisplayName("AC-02 重复用户名返回 ACCOUNT_TAKEN")
    void duplicateUsernameThrowsAccountTaken() {
        when(userRepository.selectCount(any())).thenReturn(1L);

        ApiException exception = assertThrows(ApiException.class,
                () -> authService.register(new RegisterRequest("user01", "pw123")));

        assertEquals("ACCOUNT_TAKEN", exception.getCode());
        verify(userRepository, never()).insert(any(User.class));
    }

    @Test
    @DisplayName("AC-03 正确凭据登录返回令牌")
    void loginReturnsSessionForValidCredentials() {
        when(userRepository.selectOne(any())).thenReturn(newUser("user01", "normal", "teacher"));
        when(passwordEncoder.matches(anyString(), anyString())).thenReturn(true);
        when(tokenProvider.issue(any())).thenReturn("token-1");

        AuthSession session = authService.login(new LoginRequest("user01", "pw123"));

        assertNotNull(session.accessToken());
        assertEquals("user01", session.user().username());
    }

    @Test
    @DisplayName("AC-03 错误凭据返回 INVALID_CREDENTIALS 且不发令牌")
    void loginRejectsInvalidCredentials() {
        when(userRepository.selectOne(any())).thenReturn(null);
        when(passwordEncoder.matches(anyString(), anyString())).thenReturn(false);

        ApiException exception = assertThrows(ApiException.class,
                () -> authService.login(new LoginRequest("user01", "wrong")));

        assertEquals("INVALID_CREDENTIALS", exception.getCode());
        verify(tokenProvider, never()).issue(any());
    }
}

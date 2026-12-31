package com.legalarg.annotator.modules.auth.application;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.legalarg.annotator.modules.user.entity.User;
import com.legalarg.annotator.modules.user.repository.UserRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AdminInitializerTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private PasswordEncoder passwordEncoder;

    @Test
    @DisplayName("无管理员时创建初始管理员")
    void createsAdminWhenNoneExists() {
        when(userRepository.selectCount(any())).thenReturn(0L);
        when(passwordEncoder.encode(anyString())).thenReturn("hashed");

        new AdminInitializer(userRepository, passwordEncoder, "admin", "Test-Admin-Passw0rd!", "平台管理员").run(null);

        verify(userRepository).insert(any(User.class));
    }

    @Test
    @DisplayName("已有管理员时跳过")
    void skipsWhenAdminExists() {
        when(userRepository.selectCount(any())).thenReturn(1L);

        new AdminInitializer(userRepository, passwordEncoder, "admin", "Test-Admin-Passw0rd!", "平台管理员").run(null);

        verify(userRepository, never()).insert(any(User.class));
    }

    @Test
    @DisplayName("缺少、过短或旧默认管理员密码启动校验失败")
    void rejectsMissingOrWeakPasswords() {
        assertThrows(IllegalStateException.class, () ->
                new AdminInitializer(userRepository, passwordEncoder, "admin", "", "平台管理员"));
        assertThrows(IllegalStateException.class, () ->
                new AdminInitializer(userRepository, passwordEncoder, "admin", "short", "平台管理员"));
        assertThrows(IllegalStateException.class, () ->
                new AdminInitializer(userRepository, passwordEncoder, "admin", "LegalArg2026", "平台管理员"));
    }
}

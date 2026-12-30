package com.legalarg.annotator.modules.user.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.user.dto.AdminUserSummary;
import com.legalarg.annotator.modules.user.dto.UpdateTagsRequest;
import com.legalarg.annotator.modules.user.entity.User;
import com.legalarg.annotator.modules.user.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class UserAdminServiceTest {

    private static final CurrentUser ADMIN = new CurrentUser("id-admin", "admin", "admin", List.of());
    private static final CurrentUser NORMAL = new CurrentUser("id-n", "user01", "normal", List.of());

    @Mock
    private UserRepository userRepository;

    private UserAdminService service;

    @BeforeEach
    void setUp() {
        service = new UserAdminService(userRepository);
    }

    private User user(String id, String accountType, String permissions) {
        User user = new User();
        user.setId(id);
        user.setUsername("user01");
        user.setAccountType(accountType);
        user.setPermissions(permissions);
        user.setCreatedAt(LocalDateTime.of(2026, 1, 1, 0, 0));
        return user;
    }

    @Test
    @DisplayName("AC-02 非管理员访问返回 403")
    void nonAdminForbidden() {
        ApiException exception = assertThrows(ApiException.class, () -> service.listUsers(NORMAL));
        assertEquals("FORBIDDEN", exception.getCode());
    }

    @Test
    @DisplayName("AC-01 管理员列表不含敏感字段")
    void listUsersReturnsSummary() {
        when(userRepository.selectList(any())).thenReturn(List.of(user("1", "normal", "teacher")));

        List<AdminUserSummary> result = service.listUsers(ADMIN);

        assertEquals(1, result.size());
        assertEquals(List.of("teacher"), result.get(0).permissions());
    }

    @Test
    @DisplayName("AC-07 不存在的用户返回 404")
    void unknownUserNotFound() {
        when(userRepository.selectById("nope")).thenReturn(null);

        ApiException exception = assertThrows(ApiException.class,
                () -> service.updateTags("nope", new UpdateTagsRequest(List.of()), ADMIN));

        assertEquals("NOT_FOUND", exception.getCode());
    }

    @Test
    @DisplayName("AC-06 管理员账号拒绝变更")
    void adminAccountRejected() {
        when(userRepository.selectById("admin-id")).thenReturn(user("admin-id", "admin", ""));

        ApiException exception = assertThrows(ApiException.class,
                () -> service.updateTags("admin-id", new UpdateTagsRequest(List.of("teacher")), ADMIN));

        assertEquals("VALIDATION_FAILED", exception.getCode());
    }

    @Test
    @DisplayName("AC-04 非法组合 422 且原权限位不变")
    void invalidCombinationRejectedWithoutChange() {
        when(userRepository.selectById("1")).thenReturn(user("1", "normal", "teacher,expert"));

        ApiException exception = assertThrows(ApiException.class,
                () -> service.updateTags("1", new UpdateTagsRequest(List.of("student", "teacher")), ADMIN));

        assertEquals("VALIDATION_FAILED", exception.getCode());
        verify(userRepository, never()).updateById(any(User.class));
    }

    @Test
    @DisplayName("AC-03 合法替换成功返回最新权限位")
    void validUpdateSucceeds() {
        when(userRepository.selectById("1")).thenReturn(user("1", "normal", ""));

        AdminUserSummary result =
                service.updateTags("1", new UpdateTagsRequest(List.of("teacher", "expert")), ADMIN);

        assertEquals(List.of("teacher", "expert"), result.permissions());
        verify(userRepository).updateById(any(User.class));
    }
}

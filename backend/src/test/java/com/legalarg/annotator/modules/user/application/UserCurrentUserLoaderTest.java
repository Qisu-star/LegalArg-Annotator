package com.legalarg.annotator.modules.user.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.user.entity.User;
import com.legalarg.annotator.modules.user.repository.UserRepository;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class UserCurrentUserLoaderTest {

    @Test
    @DisplayName("按 ID 读取当前用户并解析权限位")
    void loadsCurrentUser() {
        UserRepository repository = mock(UserRepository.class);
        User user = new User();
        user.setId("u1");
        user.setUsername("user01");
        user.setAccountType("normal");
        user.setPermissions("teacher,expert");
        when(repository.selectById("u1")).thenReturn(user);

        CurrentUser result = new UserCurrentUserLoader(repository).load("u1");

        assertEquals("u1", result.id());
        assertEquals(List.of("teacher", "expert"), result.permissions());
    }

    @Test
    @DisplayName("用户不存在返回 null")
    void missingUserReturnsNull() {
        UserRepository repository = mock(UserRepository.class);
        when(repository.selectById("nope")).thenReturn(null);

        assertNull(new UserCurrentUserLoader(repository).load("nope"));
    }
}

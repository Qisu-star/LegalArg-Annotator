package com.legalarg.annotator.modules.user.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.user.entity.User;
import com.legalarg.annotator.modules.user.repository.UserRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class DatabaseCurrentUserLoaderTest {

    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private DatabaseCurrentUserLoader loader;

    @Test
    @DisplayName("BR-06 按 ID 加载数据库当前账号与权限位")
    void loadsLatestUserFromDatabase() {
        User user = new User();
        user.setId("01J0000000000000000000000001");
        user.setUsername("teacher01");
        user.setAccountType("normal");
        user.setPermissions("teacher,expert");
        when(userRepository.selectById(user.getId())).thenReturn(user);

        Optional<CurrentUser> result = loader.loadById(user.getId());

        assertTrue(result.isPresent());
        assertEquals("teacher01", result.get().username());
        assertEquals("normal", result.get().accountType());
        assertEquals(List.of("teacher", "expert"), result.get().permissions());
    }

    @Test
    @DisplayName("BR-06 用户已不存在时返回 empty")
    void missingUserReturnsEmpty() {
        when(userRepository.selectById("missing")).thenReturn(null);

        assertTrue(loader.loadById("missing").isEmpty());
    }
}

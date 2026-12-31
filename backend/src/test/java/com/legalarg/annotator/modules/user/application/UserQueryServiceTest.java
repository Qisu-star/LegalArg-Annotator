package com.legalarg.annotator.modules.user.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.user.dto.AssignableUser;
import com.legalarg.annotator.modules.user.dto.AssignableUserPage;
import com.legalarg.annotator.modules.user.entity.User;
import com.legalarg.annotator.modules.user.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class UserQueryServiceTest {

    private static final CurrentUser USER =
            new CurrentUser("U00000000000000000000000001", "user01", "normal", List.of());
    private static final CurrentUser ADMIN =
            new CurrentUser("U00000000000000000000000099", "admin", "admin", List.of());

    private final UserRepository userRepository = mock(UserRepository.class);
    private final UserQueryService service = new UserQueryService(userRepository);

    @Test
    @DisplayName("AC-01 候选列表返回普通用户与专家资格标记")
    void listsNormalUsersWithExpertFlag() {
        User ordinary = user("U1", "user01", "张一", "");
        User expert = user("U2", "user02", "李二", "expert");
        when(userRepository.selectCount(any())).thenReturn(2L);
        when(userRepository.selectList(any())).thenReturn(List.of(ordinary, expert));

        AssignableUserPage page = service.listAssignableUsers(null, 1, 20, USER);

        assertEquals(2, page.items().size());
        assertEquals(2, page.total());
        assertEquals(1, page.page());
        assertEquals(20, page.pageSize());
        AssignableUser first = page.items().get(0);
        assertEquals("U1", first.id());
        assertEquals("user01", first.username());
        assertEquals("张一", first.displayName());
        assertFalse(first.expertEligible());
        assertTrue(page.items().get(1).expertEligible());
    }

    @Test
    @DisplayName("AC-01 未登录或管理员不可查询候选")
    void rejectsAnonymousAndAdmin() {
        ApiException anonymous = assertThrows(ApiException.class,
                () -> service.listAssignableUsers(null, 1, 20, null));
        assertEquals(HttpStatus.UNAUTHORIZED, anonymous.getStatus());

        ApiException admin = assertThrows(ApiException.class,
                () -> service.listAssignableUsers(null, 1, 20, ADMIN));
        assertEquals(HttpStatus.FORBIDDEN, admin.getStatus());
        verifyNoInteractions(userRepository);
    }

    @Test
    @DisplayName("AC-01 分页参数非法返回 422")
    void rejectsInvalidPagination() {
        ApiException pageZero = assertThrows(ApiException.class,
                () -> service.listAssignableUsers(null, 0, 20, USER));
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, pageZero.getStatus());

        ApiException pageSizeTooLarge = assertThrows(ApiException.class,
                () -> service.listAssignableUsers(null, 1, 101, USER));
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, pageSizeTooLarge.getStatus());
        verifyNoInteractions(userRepository);
    }

    @Test
    @DisplayName("AC-01 批量解析只返回普通用户")
    void resolvesNormalUsersByIds() {
        when(userRepository.selectList(any())).thenReturn(List.of(
                user("U1", "user01", "张一", ""),
                user("U2", "user02", "李二", "teacher,expert")));

        Map<String, AssignableUser> users = service.findNormalUsersByIds(List.of("U1", "U2", "missing"));

        assertEquals(2, users.size());
        assertEquals("张一", users.get("U1").displayName());
        assertTrue(users.get("U2").expertEligible());
    }

    private static User user(String id, String username, String displayName, String permissions) {
        User user = new User();
        user.setId(id);
        user.setUsername(username);
        user.setDisplayName(displayName);
        user.setAccountType("normal");
        user.setPermissions(permissions);
        user.setCreatedAt(LocalDateTime.now());
        return user;
    }
}

package com.legalarg.annotator.modules.user.application;

import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.common.security.CurrentUserLoader;
import com.legalarg.annotator.modules.user.domain.PermissionPolicy;
import com.legalarg.annotator.modules.user.entity.User;
import com.legalarg.annotator.modules.user.repository.UserRepository;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * 每次请求按用户 ID 读取数据库最新用户；权限位变更后无需等待客户端重新登录。
 */
@Service
public class DatabaseCurrentUserLoader implements CurrentUserLoader {

    private final UserRepository userRepository;

    public DatabaseCurrentUserLoader(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public Optional<CurrentUser> loadById(String userId) {
        if (userId == null || userId.isBlank()) {
            return Optional.empty();
        }
        User user = userRepository.selectById(userId);
        if (user == null) {
            return Optional.empty();
        }
        return Optional.of(new CurrentUser(
                user.getId(),
                user.getUsername(),
                user.getAccountType(),
                PermissionPolicy.parse(user.getPermissions())));
    }
}

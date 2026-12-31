package com.legalarg.annotator.modules.user.application;

import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.common.security.CurrentUserLoader;
import com.legalarg.annotator.modules.user.domain.PermissionPolicy;
import com.legalarg.annotator.modules.user.entity.User;
import com.legalarg.annotator.modules.user.repository.UserRepository;
import org.springframework.stereotype.Service;

/**
 * 按用户 ID 读取数据库中的当前用户（002 BR-06：权限位判定不依赖登录时的旧快照）。
 */
@Service
public class UserCurrentUserLoader implements CurrentUserLoader {

    private final UserRepository userRepository;

    public UserCurrentUserLoader(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public CurrentUser load(String userId) {
        if (userId == null || userId.isBlank()) {
            return null;
        }
        User user = userRepository.selectById(userId);
        if (user == null) {
            return null;
        }
        return new CurrentUser(
                user.getId(),
                user.getUsername(),
                user.getAccountType(),
                PermissionPolicy.parse(user.getPermissions()));
    }
}

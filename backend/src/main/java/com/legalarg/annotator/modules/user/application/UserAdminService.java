package com.legalarg.annotator.modules.user.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.user.domain.PermissionPolicy;
import com.legalarg.annotator.modules.user.dto.AdminUserSummary;
import com.legalarg.annotator.modules.user.dto.UpdateTagsRequest;
import com.legalarg.annotator.modules.user.entity.User;
import com.legalarg.annotator.modules.user.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 用户与权限位管理应用服务（002）。
 */
@Service
public class UserAdminService {

    private final UserRepository userRepository;

    public UserAdminService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public List<AdminUserSummary> listUsers(CurrentUser currentUser) {
        requireAdmin(currentUser);
        List<User> users = userRepository.selectList(
                Wrappers.<User>lambdaQuery().orderByAsc(User::getCreatedAt));
        return users.stream().map(this::toSummary).toList();
    }

    @Transactional
    public AdminUserSummary updateTags(String id, UpdateTagsRequest request, CurrentUser currentUser) {
        requireAdmin(currentUser);
        User user = userRepository.selectById(id);
        if (user == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "用户不存在");
        }
        if ("admin".equals(user.getAccountType())) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "管理员账号不可授予或撤销权限位");
        }
        if (!PermissionPolicy.isValid(request.permissions())) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "权限位组合非法");
        }
        user.setPermissions(PermissionPolicy.serialize(request.permissions()));
        user.setUpdatedAt(LocalDateTime.now());
        userRepository.updateById(user);
        return toSummary(user);
    }

    private void requireAdmin(CurrentUser currentUser) {
        if (currentUser == null || !currentUser.isAdmin()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "仅系统管理员可执行该操作");
        }
    }

    private AdminUserSummary toSummary(User user) {
        return new AdminUserSummary(
                user.getId(),
                user.getUsername(),
                user.getDisplayName(),
                user.getAccountType(),
                PermissionPolicy.parse(user.getPermissions()),
                user.getCreatedAt() == null ? null : user.getCreatedAt().toString());
    }
}

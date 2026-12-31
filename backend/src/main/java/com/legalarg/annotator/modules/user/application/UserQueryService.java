package com.legalarg.annotator.modules.user.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.user.domain.PermissionPolicy;
import com.legalarg.annotator.modules.user.dto.AssignableUser;
import com.legalarg.annotator.modules.user.dto.AssignableUserPage;
import com.legalarg.annotator.modules.user.entity.User;
import com.legalarg.annotator.modules.user.repository.UserRepository;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 面向任务模块的普通用户候选与查询服务（004 / D-02）。
 *
 * <p>系统管理员不可调用可分配用户接口；候选仅包含 accountType=normal 的用户，排除管理员。
 * 本服务只返回任务需要的身份摘要与专家资格，不暴露密码哈希。</p>
 */
@Service
public class UserQueryService {

    private static final String ACCOUNT_NORMAL = "normal";

    private final UserRepository userRepository;

    public UserQueryService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public AssignableUserPage listAssignableUsers(
            String q, int page, int pageSize, CurrentUser currentUser) {
        requireOrdinaryCaller(currentUser);
        if (page < 1) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "page 必须大于等于 1");
        }
        if (pageSize < 1 || pageSize > 100) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "pageSize 必须在 1 到 100 之间");
        }
        if (q != null && q.length() > 64) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "q 长度不能超过 64");
        }

        long total = userRepository.selectCount(assignableQuery(q));
        long offset = (long) (page - 1) * pageSize;
        List<AssignableUser> items = userRepository.selectList(
                        assignableQuery(q)
                                .orderByAsc(User::getCreatedAt)
                                .orderByAsc(User::getId)
                                .last("LIMIT " + offset + ", " + pageSize))
                .stream()
                .map(this::toAssignableUser)
                .toList();
        return new AssignableUserPage(items, total, page, pageSize);
    }

    /**
     * 任务创建/展示使用：按 ID 批量解析普通用户（管理员与不存在用户不返回）。
     */
    public Map<String, AssignableUser> findNormalUsersByIds(Collection<String> ids) {
        if (ids == null || ids.isEmpty()) {
            return Map.of();
        }
        List<String> distinctIds = ids.stream().filter(id -> id != null && !id.isBlank()).distinct().toList();
        if (distinctIds.isEmpty()) {
            return Map.of();
        }
        Map<String, AssignableUser> result = new LinkedHashMap<>();
        userRepository.selectList(Wrappers.<User>lambdaQuery()
                        .eq(User::getAccountType, ACCOUNT_NORMAL)
                        .in(User::getId, distinctIds))
                .forEach(user -> result.put(user.getId(), toAssignableUser(user)));
        return result;
    }

    private com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper<User> assignableQuery(String q) {
        var query = Wrappers.<User>lambdaQuery().eq(User::getAccountType, ACCOUNT_NORMAL);
        if (q != null && !q.isBlank()) {
            String keyword = q.trim();
            query.and(wrapper -> wrapper
                    .like(User::getUsername, keyword)
                    .or()
                    .like(User::getDisplayName, keyword));
        }
        return query;
    }

    private void requireOrdinaryCaller(CurrentUser currentUser) {
        if (currentUser == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "请先登录");
        }
        if (currentUser.isAdmin()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "系统管理员不可查询任务人员候选");
        }
    }

    private AssignableUser toAssignableUser(User user) {
        boolean expertEligible = PermissionPolicy.parse(user.getPermissions()).contains(PermissionPolicy.EXPERT);
        return new AssignableUser(user.getId(), user.getUsername(), user.getDisplayName(), expertEligible);
    }
}

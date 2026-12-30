package com.legalarg.annotator.modules.user.dto;

import java.util.List;

/**
 * 管理员用户列表项（002 BR-02）：不含密码哈希等敏感字段。
 */
public record AdminUserSummary(
        String id, String username, String displayName, String accountType,
        List<String> permissions, String createdAt) {
}

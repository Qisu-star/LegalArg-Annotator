package com.legalarg.annotator.modules.user.dto;

/**
 * 可分配为任务成员的普通用户摘要（004 / D-02）。不包含密码哈希等敏感字段。
 */
public record AssignableUser(
        String id,
        String username,
        String displayName,
        boolean expertEligible) {
}

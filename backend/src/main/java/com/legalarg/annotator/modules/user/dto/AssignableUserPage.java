package com.legalarg.annotator.modules.user.dto;

import java.util.List;

/**
 * 可分配用户分页结果（004 AC-01）。
 */
public record AssignableUserPage(
        List<AssignableUser> items,
        long total,
        int page,
        int pageSize) {
}

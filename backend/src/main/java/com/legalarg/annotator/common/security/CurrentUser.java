package com.legalarg.annotator.common.security;

import java.util.List;

/**
 * 认证后注入安全上下文的当前用户；由 {@link JwtAuthenticationFilter} 验签令牌后通过
 * {@link CurrentUserLoader} 读取数据库最新用户与权限生成（Spec 002 BR-06）。
 */
public record CurrentUser(String id, String username, String accountType, List<String> permissions) {

    public boolean isAdmin() {
        return "admin".equals(accountType);
    }
}

package com.legalarg.annotator.common.security;

import java.util.List;

/**
 * 认证后注入安全上下文的当前用户；由 {@link JwtAuthenticationFilter} 解析令牌生成。
 */
public record CurrentUser(String id, String username, String accountType, List<String> permissions) {

    public boolean isAdmin() {
        return "admin".equals(accountType);
    }
}

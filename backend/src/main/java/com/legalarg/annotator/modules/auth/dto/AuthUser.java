package com.legalarg.annotator.modules.auth.dto;

import java.util.List;

/**
 * 对外用户视图：不含密码哈希（001 BR-01 / 002 BR-02）。
 */
public record AuthUser(
        String id, String username, String displayName, String accountType, List<String> permissions) {
}

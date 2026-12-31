package com.legalarg.annotator.common.security;

/**
 * 按用户 ID 读取当前用户数据（供 JWT 过滤器在每次请求时刷新账号类型与权限位，002 BR-06）。
 */
public interface CurrentUserLoader {

    /**
     * @return 当前用户；用户不存在时返回 null
     */
    CurrentUser load(String userId);
}

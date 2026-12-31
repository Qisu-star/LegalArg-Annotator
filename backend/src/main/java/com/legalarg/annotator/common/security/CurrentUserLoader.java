package com.legalarg.annotator.common.security;

import java.util.Optional;

/**
 * 由业务侧提供的最小用户加载端口：按已验签令牌中的用户 ID 读取当前用户与权限。
 * 认证过滤器只依赖本接口，确保 common 不反向依赖具体业务模块。
 */
public interface CurrentUserLoader {

    /** 用户不存在时返回 empty；权限位以数据库当前值为准。 */
    Optional<CurrentUser> loadById(String userId);
}

-- 001/002：平台用户表（ULID 主键，阶段 0 验收决议 D-01）。
-- 初始管理员由应用启动引导（AdminInitializer）生成，迁移不硬编码密码哈希。
CREATE TABLE `user` (
    id CHAR(26) NOT NULL,
    username VARCHAR(64) NOT NULL,
    display_name VARCHAR(64) NULL,
    password_hash VARCHAR(255) NOT NULL,
    account_type VARCHAR(16) NOT NULL,
    permissions VARCHAR(255) NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_user_username (username)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

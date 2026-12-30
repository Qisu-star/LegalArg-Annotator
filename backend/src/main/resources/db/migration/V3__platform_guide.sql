-- 003：指南表（ULID 主键，D-01）。发布后只读，无更新/删除操作。
CREATE TABLE guide (
    id CHAR(26) NOT NULL,
    name VARCHAR(128) NOT NULL,
    version VARCHAR(32) NOT NULL,
    content TEXT NOT NULL,
    tags_json TEXT NOT NULL,
    used TINYINT(1) NOT NULL DEFAULT 0,
    created_by VARCHAR(64) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

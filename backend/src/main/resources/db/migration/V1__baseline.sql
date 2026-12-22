-- LegalArg-Annotator 数据库基线。
-- 业务表由对应 Spec 随契约与测试一并引入；本迁移只建立基础设施元数据表。
CREATE TABLE app_metadata (
    meta_key VARCHAR(64) NOT NULL,
    meta_value VARCHAR(255) NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (meta_key)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

INSERT INTO app_metadata (meta_key, meta_value) VALUES ('schema_baseline', '1');

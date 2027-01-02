-- 010/011：裁定工作记录、来源映射与打回批注。
-- 一次裁定使用一条 adjudication_version 记录：start 创建 draft，confirm 转为 confirmed，
-- reject/cancel 转为 rejected/cancelled；新裁定新建记录。

CREATE TABLE adjudication_version (
    id CHAR(26) NOT NULL,
    task_id CHAR(26) NOT NULL,
    doc_id CHAR(26) NOT NULL,
    stage VARCHAR(16) NOT NULL,
    base_version_id CHAR(26) NOT NULL,
    status VARCHAR(16) NOT NULL,
    result_json LONGTEXT NULL,
    selections_json LONGTEXT NULL,
    edits_json LONGTEXT NULL,
    snapshot_json LONGTEXT NULL,
    adjudicator_id CHAR(26) NOT NULL,
    transferred_expert_id CHAR(26) NULL,
    transferred_at DATETIME NULL,
    started_at DATETIME NOT NULL,
    finished_at DATETIME NULL,
    confirmed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_adjudication_doc_stage_status (doc_id, stage, status),
    KEY idx_adjudication_task (task_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE source_mapping (
    id CHAR(26) NOT NULL,
    version_id CHAR(26) NOT NULL,
    object_ref VARCHAR(160) NOT NULL,
    source_type VARCHAR(16) NOT NULL,
    source_version_id CHAR(26) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_source_mapping_version_object (version_id, object_ref),
    CONSTRAINT fk_source_mapping_version FOREIGN KEY (version_id) REFERENCES adjudication_version (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE comment (
    id CHAR(26) NOT NULL,
    adjudication_id CHAR(26) NOT NULL,
    target_type VARCHAR(24) NOT NULL,
    target_ref VARCHAR(160) NULL,
    comment_text VARCHAR(2000) NOT NULL,
    author_id CHAR(26) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_comment_adjudication (adjudication_id),
    CONSTRAINT fk_comment_adjudication FOREIGN KEY (adjudication_id) REFERENCES adjudication_version (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

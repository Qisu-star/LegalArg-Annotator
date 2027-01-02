-- 012：任务结果异步导出记录与前端渲染图示资产暂存。
-- 跨模块（task/user/guide）只存 ID，不建物理外键；导出模块内部资产表使用外键。

CREATE TABLE export_record (
    id CHAR(26) NOT NULL,
    task_id CHAR(26) NOT NULL,
    requested_by CHAR(26) NOT NULL,
    format VARCHAR(8) NOT NULL,
    status VARCHAR(16) NOT NULL,
    progress INT NOT NULL DEFAULT 0,
    file_name VARCHAR(255) NOT NULL,
    guide_id CHAR(26) NULL,
    guide_version VARCHAR(32) NULL,
    request_id VARCHAR(128) NOT NULL,
    diagram_upload_id CHAR(26) NULL,
    artifact_path VARCHAR(512) NULL,
    artifact_mime VARCHAR(128) NULL,
    artifact_size BIGINT NULL,
    failure_reason VARCHAR(500) NULL,
    created_at DATETIME NOT NULL,
    started_at DATETIME NULL,
    completed_at DATETIME NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    KEY idx_export_task (task_id),
    KEY idx_export_requested_by (requested_by),
    KEY idx_export_status (status)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE diagram_upload (
    id CHAR(26) NOT NULL,
    task_id CHAR(26) NOT NULL,
    format VARCHAR(8) NOT NULL,
    uploaded_by CHAR(26) NOT NULL,
    expires_at DATETIME NOT NULL,
    consumed_at DATETIME NULL,
    consumed_export_id CHAR(26) NULL,
    created_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    KEY idx_diagram_upload_task (task_id),
    KEY idx_diagram_upload_expires (expires_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE diagram_asset (
    id CHAR(26) NOT NULL,
    upload_id CHAR(26) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(64) NOT NULL,
    byte_size BIGINT NOT NULL,
    storage_path VARCHAR(512) NOT NULL,
    seq INT NOT NULL,
    created_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    KEY idx_diagram_asset_upload (upload_id),
    CONSTRAINT fk_diagram_asset_upload FOREIGN KEY (upload_id)
        REFERENCES diagram_upload (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- 004：任务、成员、文书与初始阶段状态。所有 ID 均为 ULID（D-01）。
-- 任务创建后成员/文书/指南不可修改，任务不提供删除；任务状态由后续 Spec 推进。

CREATE TABLE task (
    id CHAR(26) NOT NULL,
    name VARCHAR(128) NOT NULL,
    creator_id CHAR(26) NOT NULL,
    guide_id CHAR(26) NOT NULL,
    status VARCHAR(24) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    completed_at DATETIME NULL,
    PRIMARY KEY (id),
    KEY idx_task_creator_status (creator_id, status),
    KEY idx_task_guide (guide_id),
    CONSTRAINT fk_task_creator FOREIGN KEY (creator_id) REFERENCES `user` (id),
    CONSTRAINT fk_task_guide FOREIGN KEY (guide_id) REFERENCES guide (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE task_member (
    id CHAR(26) NOT NULL,
    task_id CHAR(26) NOT NULL,
    user_id CHAR(26) NOT NULL,
    role VARCHAR(16) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_task_member_role (task_id, user_id, role),
    KEY idx_task_member_user (user_id),
    CONSTRAINT fk_task_member_task FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE CASCADE,
    CONSTRAINT fk_task_member_user FOREIGN KEY (user_id) REFERENCES `user` (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE document (
    id CHAR(26) NOT NULL,
    task_id CHAR(26) NOT NULL,
    name VARCHAR(128) NOT NULL,
    full_text LONGTEXT NOT NULL,
    reasoning_start INT NOT NULL,
    reasoning_end INT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_document_task_order (task_id, sort_order),
    CONSTRAINT fk_document_task FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE document_stage (
    id CHAR(26) NOT NULL,
    task_id CHAR(26) NOT NULL,
    doc_id CHAR(26) NOT NULL,
    stage VARCHAR(16) NOT NULL,
    stage_status VARCHAR(24) NOT NULL,
    stage_locked TINYINT(1) NOT NULL DEFAULT 0,
    adjudication_started_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_document_stage (task_id, doc_id, stage),
    KEY idx_document_stage_doc (doc_id),
    CONSTRAINT fk_document_stage_task FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE CASCADE,
    CONSTRAINT fk_document_stage_document FOREIGN KEY (doc_id) REFERENCES document (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

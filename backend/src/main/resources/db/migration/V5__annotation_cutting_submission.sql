-- 006/007：标注草稿、切割提交版本、当前有效版本指针与 requestId 幂等记录。
-- 阶段 1 当前只落库 cutting；要素/关系版本表在 008/009 追加。

CREATE TABLE annotation_draft (
    id CHAR(26) NOT NULL,
    task_id CHAR(26) NOT NULL,
    doc_id CHAR(26) NOT NULL,
    stage VARCHAR(16) NOT NULL,
    author_id CHAR(26) NOT NULL,
    content_json LONGTEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_annotation_draft (task_id, doc_id, stage, author_id),
    KEY idx_annotation_draft_doc (doc_id),
    CONSTRAINT fk_annotation_draft_task FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE CASCADE,
    CONSTRAINT fk_annotation_draft_document FOREIGN KEY (doc_id) REFERENCES document (id) ON DELETE CASCADE,
    CONSTRAINT fk_annotation_draft_author FOREIGN KEY (author_id) REFERENCES `user` (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE annotation_slot (
    id CHAR(26) NOT NULL,
    task_id CHAR(26) NOT NULL,
    doc_id CHAR(26) NOT NULL,
    stage VARCHAR(16) NOT NULL,
    author_id CHAR(26) NOT NULL,
    latest_version_id CHAR(26) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_annotation_slot (task_id, doc_id, stage, author_id),
    KEY idx_annotation_slot_doc (doc_id),
    CONSTRAINT fk_annotation_slot_task FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE CASCADE,
    CONSTRAINT fk_annotation_slot_document FOREIGN KEY (doc_id) REFERENCES document (id) ON DELETE CASCADE,
    CONSTRAINT fk_annotation_slot_author FOREIGN KEY (author_id) REFERENCES `user` (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE cutting_version (
    id CHAR(26) NOT NULL,
    doc_id CHAR(26) NOT NULL,
    author_id CHAR(26) NOT NULL,
    status VARCHAR(16) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_cutting_version_doc_created (doc_id, created_at),
    KEY idx_cutting_version_author (author_id),
    CONSTRAINT fk_cutting_version_document FOREIGN KEY (doc_id) REFERENCES document (id) ON DELETE CASCADE,
    CONSTRAINT fk_cutting_version_author FOREIGN KEY (author_id) REFERENCES `user` (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE cutting_unit (
    id CHAR(26) NOT NULL,
    version_id CHAR(26) NOT NULL,
    `start` INT NOT NULL,
    `end` INT NOT NULL,
    seq INT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_cutting_unit_version_seq (version_id, seq),
    CONSTRAINT fk_cutting_unit_version FOREIGN KEY (version_id) REFERENCES cutting_version (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE request_idempotency (
    id CHAR(26) NOT NULL,
    user_id CHAR(26) NOT NULL,
    operation VARCHAR(160) NOT NULL,
    request_id VARCHAR(128) NOT NULL,
    response_json LONGTEXT NOT NULL,
    created_at DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_request_idempotency (user_id, operation, request_id),
    KEY idx_request_idempotency_expires (expires_at),
    CONSTRAINT fk_request_idempotency_user FOREIGN KEY (user_id) REFERENCES `user` (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

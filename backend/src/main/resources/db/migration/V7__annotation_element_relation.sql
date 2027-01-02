-- 008/009：要素/关系提交版本与打回重开轮次。
-- 统一切割/要素快照由 010 的 confirmed adjudication_version 保存；annotation_slot 对
-- cutting 指向 cutting_version，对 element/relation 指向 annotation_version。

ALTER TABLE document_stage
    ADD COLUMN adjudication_round INT NOT NULL DEFAULT 0 AFTER adjudication_started_at;

ALTER TABLE annotation_slot
    ADD COLUMN submit_round INT NOT NULL DEFAULT 0 AFTER latest_version_id;

CREATE TABLE annotation_version (
    id CHAR(26) NOT NULL,
    doc_id CHAR(26) NOT NULL,
    stage VARCHAR(16) NOT NULL,
    author_id CHAR(26) NOT NULL,
    status VARCHAR(16) NOT NULL,
    layout_json LONGTEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_annotation_version_doc_stage_created (doc_id, stage, created_at),
    KEY idx_annotation_version_author (author_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE element (
    id CHAR(26) NOT NULL,
    version_id CHAR(26) NOT NULL,
    element_key CHAR(26) NOT NULL,
    primary_label VARCHAR(16) NOT NULL,
    sub_type VARCHAR(16) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_element_version_key (version_id, element_key),
    KEY idx_element_key (element_key),
    CONSTRAINT fk_element_version FOREIGN KEY (version_id) REFERENCES annotation_version (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE relation (
    id CHAR(26) NOT NULL,
    version_id CHAR(26) NOT NULL,
    relation_key VARCHAR(128) NOT NULL,
    kind VARCHAR(8) NOT NULL,
    operands_json LONGTEXT NOT NULL,
    seq INT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_relation_version_key (version_id, relation_key),
    UNIQUE KEY uk_relation_version_seq (version_id, seq),
    CONSTRAINT fk_relation_version FOREIGN KEY (version_id) REFERENCES annotation_version (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

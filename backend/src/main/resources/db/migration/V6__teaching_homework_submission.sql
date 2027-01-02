-- 014–016：教学作业与提交（独立教学域，不引用正式任务/标注/裁定表）。
-- 发布作业时快照指南名称/版本/标签与权威预切边界；参考答案与作答以 JSON 保存。

CREATE TABLE homework (
    id CHAR(26) NOT NULL,
    title VARCHAR(200) NOT NULL,
    type VARCHAR(16) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'published',
    guide_id CHAR(26) NOT NULL,
    guide_name VARCHAR(128) NOT NULL,
    guide_version VARCHAR(32) NOT NULL,
    guide_tags_json LONGTEXT NOT NULL,
    teacher_id CHAR(26) NOT NULL,
    document_name VARCHAR(255) NOT NULL,
    full_text LONGTEXT NOT NULL,
    reasoning_start INT NOT NULL,
    reasoning_end INT NOT NULL,
    precut_boundaries_json LONGTEXT NOT NULL,
    fixed_elements_json LONGTEXT NULL,
    reference_answer_json LONGTEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_homework_teacher_created (teacher_id, created_at),
    KEY idx_homework_status_created (status, created_at),
    CONSTRAINT fk_homework_guide FOREIGN KEY (guide_id) REFERENCES guide (id),
    CONSTRAINT fk_homework_teacher FOREIGN KEY (teacher_id) REFERENCES `user` (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE submission (
    id CHAR(26) NOT NULL,
    homework_id CHAR(26) NOT NULL,
    student_id CHAR(26) NOT NULL,
    answer_json LONGTEXT NOT NULL,
    score DECIMAL(5, 4) NOT NULL,
    request_id VARCHAR(128) NOT NULL,
    submitted_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_submission_homework_student (homework_id, student_id),
    KEY idx_submission_student (student_id),
    CONSTRAINT fk_submission_homework FOREIGN KEY (homework_id) REFERENCES homework (id) ON DELETE CASCADE,
    CONSTRAINT fk_submission_student FOREIGN KEY (student_id) REFERENCES `user` (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

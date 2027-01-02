package com.legalarg.annotator.modules.teaching.application;

import com.legalarg.annotator.modules.teaching.entity.Submission;
import com.legalarg.annotator.modules.teaching.repository.SubmissionRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 提交写入的独立事务边界：唯一键冲突时只回滚写入事务，调用方可在事务外重读首次成功结果。
 */
@Component
public class TeachingSubmissionWriter {

    private final SubmissionRepository submissionRepository;

    public TeachingSubmissionWriter(SubmissionRepository submissionRepository) {
        this.submissionRepository = submissionRepository;
    }

    @Transactional
    public void insert(Submission submission) {
        submissionRepository.insert(submission);
    }
}

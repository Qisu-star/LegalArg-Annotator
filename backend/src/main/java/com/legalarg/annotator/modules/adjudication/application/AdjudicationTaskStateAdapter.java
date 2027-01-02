package com.legalarg.annotator.modules.adjudication.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.legalarg.annotator.common.adjudication.AdjudicationTaskState;
import com.legalarg.annotator.common.adjudication.AdjudicationTaskStateQuery;
import com.legalarg.annotator.modules.adjudication.entity.AdjudicationVersion;
import com.legalarg.annotator.modules.adjudication.repository.AdjudicationVersionRepository;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * 005 我的任务裁定入口状态端口实现。
 */
@Service
public class AdjudicationTaskStateAdapter implements AdjudicationTaskStateQuery {

    private final AdjudicationVersionRepository repository;

    public AdjudicationTaskStateAdapter(AdjudicationVersionRepository repository) {
        this.repository = repository;
    }

    @Override
    public Optional<AdjudicationTaskState> findActiveDraft(
            String taskId, String docId, String stage) {
        AdjudicationVersion record = repository.selectOne(
                Wrappers.<AdjudicationVersion>lambdaQuery()
                        .eq(AdjudicationVersion::getTaskId, taskId)
                        .eq(AdjudicationVersion::getDocId, docId)
                        .eq(AdjudicationVersion::getStage, stage)
                        .eq(AdjudicationVersion::getStatus, "draft")
                        .orderByDesc(AdjudicationVersion::getStartedAt)
                        .last("LIMIT 1"));
        return Optional.ofNullable(record).map(this::toState);
    }

    @Override
    public Optional<AdjudicationTaskState> findLatestRejected(
            String taskId, String docId, String stage) {
        AdjudicationVersion record = repository.selectOne(
                Wrappers.<AdjudicationVersion>lambdaQuery()
                        .eq(AdjudicationVersion::getTaskId, taskId)
                        .eq(AdjudicationVersion::getDocId, docId)
                        .eq(AdjudicationVersion::getStage, stage)
                        .eq(AdjudicationVersion::getStatus, "rejected")
                        .orderByDesc(AdjudicationVersion::getFinishedAt)
                        .last("LIMIT 1"));
        return Optional.ofNullable(record).map(this::toState);
    }

    private AdjudicationTaskState toState(AdjudicationVersion record) {
        return new AdjudicationTaskState(
                record.getId(),
                record.getTaskId(),
                record.getDocId(),
                record.getStage(),
                record.getStatus(),
                record.getAdjudicatorId(),
                record.getTransferredExpertId());
    }
}

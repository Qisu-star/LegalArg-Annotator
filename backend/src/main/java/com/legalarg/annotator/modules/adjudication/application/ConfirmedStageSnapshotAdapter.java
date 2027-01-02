package com.legalarg.annotator.modules.adjudication.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.legalarg.annotator.common.annotation.ConfirmedStageSnapshotQuery;
import com.legalarg.annotator.common.annotation.ConfirmedStageSnapshotView;
import com.legalarg.annotator.modules.adjudication.entity.AdjudicationVersion;
import com.legalarg.annotator.modules.adjudication.repository.AdjudicationVersionRepository;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * 裁定模块对外的已确认统一快照端口实现（008/009/010/012 使用）。
 */
@Service
public class ConfirmedStageSnapshotAdapter implements ConfirmedStageSnapshotQuery {

    private final AdjudicationVersionRepository repository;

    public ConfirmedStageSnapshotAdapter(AdjudicationVersionRepository repository) {
        this.repository = repository;
    }

    @Override
    public Optional<ConfirmedStageSnapshotView> findConfirmed(
            String taskId, String docId, String stage) {
        AdjudicationVersion record = repository.selectOne(
                Wrappers.<AdjudicationVersion>lambdaQuery()
                        .eq(AdjudicationVersion::getTaskId, taskId)
                        .eq(AdjudicationVersion::getDocId, docId)
                        .eq(AdjudicationVersion::getStage, stage)
                        .eq(AdjudicationVersion::getStatus, "confirmed")
                        .orderByDesc(AdjudicationVersion::getConfirmedAt)
                        .last("LIMIT 1"));
        if (record == null || record.getSnapshotJson() == null
                || record.getSnapshotJson().isBlank()) {
            return Optional.empty();
        }
        return Optional.of(new ConfirmedStageSnapshotView(
                record.getId(),
                record.getTaskId(),
                record.getDocId(),
                record.getStage(),
                record.getSnapshotJson(),
                record.getConfirmedAt()));
    }
}

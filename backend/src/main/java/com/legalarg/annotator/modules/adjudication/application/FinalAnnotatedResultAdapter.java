package com.legalarg.annotator.modules.adjudication.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.legalarg.annotator.common.annotation.FinalAnnotatedResult;
import com.legalarg.annotator.common.annotation.FinalAnnotatedResultQuery;
import com.legalarg.annotator.common.annotation.SourceMappingData;
import com.legalarg.annotator.modules.adjudication.entity.AdjudicationVersion;
import com.legalarg.annotator.modules.adjudication.entity.SourceMapping;
import com.legalarg.annotator.modules.adjudication.repository.AdjudicationVersionRepository;
import com.legalarg.annotator.modules.adjudication.repository.SourceMappingRepository;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * 最终关系裁定结果端口实现；只返回 confirmed relation 快照及逐对象来源映射。
 */
@Service
public class FinalAnnotatedResultAdapter implements FinalAnnotatedResultQuery {

    private final AdjudicationVersionRepository versionRepository;
    private final SourceMappingRepository sourceMappingRepository;

    public FinalAnnotatedResultAdapter(
            AdjudicationVersionRepository versionRepository,
            SourceMappingRepository sourceMappingRepository) {
        this.versionRepository = versionRepository;
        this.sourceMappingRepository = sourceMappingRepository;
    }

    @Override
    public Optional<FinalAnnotatedResult> findFinal(String taskId, String docId) {
        AdjudicationVersion record = versionRepository.selectOne(
                Wrappers.<AdjudicationVersion>lambdaQuery()
                        .eq(AdjudicationVersion::getTaskId, taskId)
                        .eq(AdjudicationVersion::getDocId, docId)
                        .eq(AdjudicationVersion::getStage, "relation")
                        .eq(AdjudicationVersion::getStatus, "confirmed")
                        .orderByDesc(AdjudicationVersion::getConfirmedAt)
                        .last("LIMIT 1"));
        if (record == null || record.getSnapshotJson() == null) {
            return Optional.empty();
        }
        List<SourceMappingData> mappings = sourceMappingRepository.selectList(
                        Wrappers.<SourceMapping>lambdaQuery()
                                .eq(SourceMapping::getVersionId, record.getId())
                                .orderByAsc(SourceMapping::getCreatedAt)
                                .orderByAsc(SourceMapping::getObjectRef))
                .stream()
                .map(row -> new SourceMappingData(
                        row.getObjectRef(), row.getSourceType(), row.getSourceVersionId()))
                .toList();
        return Optional.of(new FinalAnnotatedResult(
                record.getId(), record.getTaskId(), record.getDocId(), record.getStage(),
                record.getSnapshotJson(), record.getConfirmedAt(), mappings));
    }
}

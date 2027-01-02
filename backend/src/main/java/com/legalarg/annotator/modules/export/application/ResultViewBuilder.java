package com.legalarg.annotator.modules.export.application;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalarg.annotator.common.annotation.FinalAnnotatedResult;
import com.legalarg.annotator.common.annotation.FinalAnnotatedResultQuery;
import com.legalarg.annotator.common.annotation.StageSnapshot;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.modules.export.dto.DocumentResultView;
import com.legalarg.annotator.modules.export.dto.GuideVersionView;
import com.legalarg.annotator.modules.export.dto.SourceMappingView;
import com.legalarg.annotator.modules.export.dto.TaskResultView;
import com.legalarg.annotator.modules.guide.application.GuideService;
import com.legalarg.annotator.modules.guide.dto.GuideDetail;
import com.legalarg.annotator.modules.task.application.TaskStageGateway;
import com.legalarg.annotator.modules.task.dto.TaskDocumentView;
import com.legalarg.annotator.modules.task.dto.TaskParticipation;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * 从 confirmed relation 快照构建 012 结果视图；不使用任何标注提交或裁定草稿。
 */
@Component
public class ResultViewBuilder {

    private final TaskStageGateway taskStageGateway;
    private final FinalAnnotatedResultQuery finalAnnotatedResultQuery;
    private final GuideService guideService;
    private final ObjectMapper objectMapper;

    public ResultViewBuilder(
            TaskStageGateway taskStageGateway,
            FinalAnnotatedResultQuery finalAnnotatedResultQuery,
            GuideService guideService,
            ObjectMapper objectMapper) {
        this.taskStageGateway = taskStageGateway;
        this.finalAnnotatedResultQuery = finalAnnotatedResultQuery;
        this.guideService = guideService;
        this.objectMapper = objectMapper;
    }

    public TaskResultView build(String taskId) {
        TaskParticipation participation = taskStageGateway.getTaskParticipation(taskId);
        GuideVersionView guide = null;
        if (participation.guideId() != null) {
            GuideDetail detail = guideService.getGuide(participation.guideId());
            guide = new GuideVersionView(detail.id(), detail.name(), detail.version());
        }
        List<DocumentResultView> documents = taskStageGateway.getTaskDocuments(taskId).stream()
                .map(document -> documentResult(taskId, document))
                .toList();
        return new TaskResultView(
                taskId,
                participation.name(),
                participation.status(),
                participation.completedAt() == null ? null : participation.completedAt().toString(),
                guide,
                documents);
    }

    private DocumentResultView documentResult(String taskId, TaskDocumentView document) {
        FinalAnnotatedResult finalResult = finalAnnotatedResultQuery.findFinal(taskId, document.docId())
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "TASK_NOT_COMPLETED",
                        "任务尚未完成或最终裁定版本不存在"));
        StageSnapshot snapshot = readSnapshot(finalResult.snapshotJson());
        List<SourceMappingView> mappings = finalResult.sourceMappings().stream()
                .map(mapping -> new SourceMappingView(
                        mapping.objectRef(), mapping.sourceType(), mapping.sourceVersionId()))
                .toList();
        return new DocumentResultView(
                document.docId(),
                document.name(),
                document.fullText(),
                document.reasoningStart(),
                document.reasoningEnd(),
                finalResult.versionId(),
                finalResult.confirmedAt() == null ? null : finalResult.confirmedAt().toString(),
                snapshot.cuttingUnits(),
                snapshot.elements(),
                snapshot.relations(),
                snapshot.layout(),
                mappings);
    }

    private StageSnapshot readSnapshot(String snapshotJson) {
        try {
            return objectMapper.readValue(snapshotJson, StageSnapshot.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("最终裁定快照无法解析", exception);
        }
    }
}

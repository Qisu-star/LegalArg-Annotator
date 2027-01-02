package com.legalarg.annotator.modules.adjudication.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.legalarg.annotator.common.annotation.StageSnapshot;
import com.legalarg.annotator.modules.annotation.dto.WorkbenchDocument;
import java.util.List;

/**
 * 裁定工作台读取响应（010）：记录状态、提交、差异、草稿结果、预览与来源映射。
 */
public record AdjudicationDetailView(
        String id,
        String taskId,
        String docId,
        WorkbenchDocument document,
        String stage,
        String status,
        String stageStatus,
        String baseVersionId,
        String adjudicatorId,
        String adjudicatorName,
        List<AdjudicationExpertView> experts,
        String transferredExpertId,
        String transferredExpertName,
        String transferredAt,
        String startedAt,
        String finishedAt,
        String confirmedAt,
        List<AdjudicationSubmissionView> submissions,
        ConsistencySummaryView consistency,
        List<CuttingBoundaryDiffView> cuttingBoundaryDiffs,
        List<ElementDiffView> elementDiffs,
        List<RelationDiffView> relationDiffs,
        AdjudicationResultView result,
        JsonNode selections,
        JsonNode edits,
        StageSnapshot preview,
        List<SourceMappingView> sourceMappings) {
}

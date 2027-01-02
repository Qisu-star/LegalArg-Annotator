package com.legalarg.annotator.modules.adjudication.dto;

import com.legalarg.annotator.common.annotation.StageElement;
import com.legalarg.annotator.modules.annotation.dto.WorkbenchDocument;
import java.util.List;

/**
 * 待裁定查看（010）：阶段为 pending_adjudication 时返回全部当前提交、一致率与差异；
 * 阶段已进入 adjudicating 时也允许读取并返回 activeAdjudicationId 供工作台恢复。
 */
public record AdjudicationPendingView(
        String taskId,
        String docId,
        WorkbenchDocument document,
        String stage,
        String stageStatus,
        List<StageElement> elements,
        String activeAdjudicationId,
        String defaultBaseVersionId,
        List<AdjudicationSubmissionView> submissions,
        ConsistencySummaryView consistency,
        List<CuttingBoundaryDiffView> cuttingBoundaryDiffs,
        List<ElementDiffView> elementDiffs,
        List<RelationDiffView> relationDiffs) {
}

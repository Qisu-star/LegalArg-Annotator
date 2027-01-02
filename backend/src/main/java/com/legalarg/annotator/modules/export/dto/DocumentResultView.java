package com.legalarg.annotator.modules.export.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.legalarg.annotator.common.annotation.AnnotationRelation;
import com.legalarg.annotator.common.annotation.StageCuttingUnit;
import com.legalarg.annotator.common.annotation.StageElement;
import java.util.List;

/**
 * 单份文书的最终关系裁定结果（012）；不含任何提交草稿或裁定草稿。
 */
public record DocumentResultView(
        String docId,
        String name,
        String fullText,
        int reasoningStart,
        int reasoningEnd,
        String finalAdjudicationVersionId,
        String confirmedAt,
        List<StageCuttingUnit> cuttingUnits,
        List<StageElement> elements,
        List<AnnotationRelation> relations,
        JsonNode layout,
        List<SourceMappingView> sourceMappings) {
}

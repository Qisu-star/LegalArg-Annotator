package com.legalarg.annotator.modules.adjudication.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.legalarg.annotator.common.annotation.AnnotationRelation;
import com.legalarg.annotator.common.annotation.ElementAssignment;
import java.util.List;

/**
 * 裁定当前草稿/最终预览内容（010）。按阶段只填充对应部分。
 */
public record AdjudicationResultView(
        List<AdjudicationCuttingUnit> units,
        List<ElementAssignment> elements,
        List<AnnotationRelation> relations,
        JsonNode layout) {
}

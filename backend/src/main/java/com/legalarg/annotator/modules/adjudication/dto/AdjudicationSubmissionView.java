package com.legalarg.annotator.modules.adjudication.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.legalarg.annotator.common.annotation.AnnotationRelation;
import com.legalarg.annotator.common.annotation.ElementAssignment;
import com.legalarg.annotator.common.annotation.StageCuttingUnit;
import java.util.List;

/**
 * 待裁定查看中的一份当前有效提交（010/011）；只暴露本阶段提交内容。
 */
public record AdjudicationSubmissionView(
        String versionId,
        String authorId,
        String authorName,
        String submittedAt,
        String stage,
        List<StageCuttingUnit> units,
        List<ElementAssignment> elements,
        List<AnnotationRelation> relations,
        JsonNode layout) {
}

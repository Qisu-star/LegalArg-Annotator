package com.legalarg.annotator.modules.annotation.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.legalarg.annotator.common.annotation.AnnotationRelation;
import java.util.List;

/**
 * 关系阶段当前有效提交版本（009）。
 */
public record AnnotationRelationVersion(
        String id,
        String submittedAt,
        List<AnnotationRelation> relations,
        JsonNode layout) {
}

package com.legalarg.annotator.modules.annotation.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.legalarg.annotator.common.annotation.AnnotationRelation;
import java.util.List;

/**
 * 关系草稿响应（009）：关系与布局。
 */
public record RelationDraftView(
        List<AnnotationRelation> relations,
        JsonNode layout,
        String updatedAt) {
}

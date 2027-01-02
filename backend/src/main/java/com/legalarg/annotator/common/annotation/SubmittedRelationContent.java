package com.legalarg.annotator.common.annotation;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;

/**
 * 关系提交版本内容（模块间读取模型）；布局是前端/013 生成的不透明 JSON，服务端不解释图形。
 */
public record SubmittedRelationContent(List<AnnotationRelation> relations, JsonNode layout) {

    public SubmittedRelationContent {
        relations = relations == null ? List.of() : List.copyOf(relations);
    }
}

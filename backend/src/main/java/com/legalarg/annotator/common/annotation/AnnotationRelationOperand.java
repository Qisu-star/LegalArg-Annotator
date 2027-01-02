package com.legalarg.annotator.common.annotation;

/**
 * 关系操作数引用（009）：{@code kind} 为 element 或 relation。
 */
public record AnnotationRelationOperand(String kind, String key) {

    public boolean isElement() {
        return "element".equals(kind);
    }

    public boolean isRelation() {
        return "relation".equals(kind);
    }
}

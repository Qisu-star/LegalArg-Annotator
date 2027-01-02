package com.legalarg.annotator.common.annotation;

import java.util.List;

/**
 * 要素提交版本内容（模块间读取模型）：标签分配列表。
 */
public record SubmittedElementContent(List<ElementAssignment> elements) {

    public SubmittedElementContent {
        elements = elements == null ? List.of() : List.copyOf(elements);
    }
}

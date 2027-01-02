package com.legalarg.annotator.modules.annotation.dto;

import com.legalarg.annotator.common.annotation.ElementAssignment;
import java.util.List;

/**
 * 要素阶段当前有效提交版本（008）。
 */
public record AnnotationElementVersion(
        String id,
        String submittedAt,
        List<ElementAssignment> elements) {
}

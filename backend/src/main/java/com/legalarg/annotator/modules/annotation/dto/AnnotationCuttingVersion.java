package com.legalarg.annotator.modules.annotation.dto;

import java.util.List;

/**
 * 本人当前有效的切割版本（006 AC-01/AC-04）。
 */
public record AnnotationCuttingVersion(
        String id,
        String submittedAt,
        List<CuttingVersionUnit> units) {
}

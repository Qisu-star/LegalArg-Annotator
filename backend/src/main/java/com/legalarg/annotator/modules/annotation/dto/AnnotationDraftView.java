package com.legalarg.annotator.modules.annotation.dto;

import java.util.List;

/**
 * 草稿视图（006 AC-01/AC-02）。
 */
public record AnnotationDraftView(List<CuttingUnitView> units, String updatedAt) {
}

package com.legalarg.annotator.modules.export.dto;

/**
 * 012 结果中的逐对象来源映射（objectRef=unit:/element:/relation:）。
 */
public record SourceMappingView(
        String objectRef,
        String sourceType,
        String sourceVersionId) {
}

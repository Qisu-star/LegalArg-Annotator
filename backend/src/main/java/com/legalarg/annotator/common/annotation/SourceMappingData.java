package com.legalarg.annotator.common.annotation;

/**
 * 已确认裁定版本的逐对象来源（012 结果/导出读取）。
 */
public record SourceMappingData(
        String objectRef,
        String sourceType,
        String sourceVersionId) {
}

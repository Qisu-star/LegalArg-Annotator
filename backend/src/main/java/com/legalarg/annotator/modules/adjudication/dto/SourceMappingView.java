package com.legalarg.annotator.modules.adjudication.dto;

/**
 * 来源映射：objectRef 如 unit:&lt;key&gt;、element:&lt;key&gt;、relation:&lt;key&gt;。
 */
public record SourceMappingView(
        String objectRef,
        String sourceType,
        String sourceVersionId) {
}

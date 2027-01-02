package com.legalarg.annotator.modules.task.dto;

/**
 * 012 结果/导出使用的文书元数据与全文（不暴露给管理员）。
 */
public record TaskDocumentView(
        String docId,
        String name,
        String fullText,
        int reasoningStart,
        int reasoningEnd,
        int sortOrder) {
}

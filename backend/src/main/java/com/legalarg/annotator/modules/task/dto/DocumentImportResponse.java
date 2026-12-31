package com.legalarg.annotator.modules.task.dto;

/**
 * 文书导入/文本抽取响应（004 AC-02）。
 */
public record DocumentImportResponse(
        String fileName,
        String fileType,
        String fullText,
        int charCount) {
}

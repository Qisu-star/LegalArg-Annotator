package com.legalarg.annotator.modules.teaching.dto;

/**
 * 发布作业时提交的文书全文与裁判理由范围；预切边界由服务端派生。
 */
public record TeachingDocumentInput(
        String name,
        String fullText,
        Integer reasoningStart,
        Integer reasoningEnd) {
}

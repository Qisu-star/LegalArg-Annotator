package com.legalarg.annotator.modules.task.dto;

/**
 * 创建任务时的一份文书及已确认的裁判理由范围（004）。
 */
public record CreateTaskDocument(
        String name,
        String fullText,
        Integer reasoningStart,
        Integer reasoningEnd) {
}

package com.legalarg.annotator.modules.annotation.dto;

/**
 * 切割工作台需要的文书与裁判理由范围（007）。
 */
public record WorkbenchDocument(
        String id,
        String name,
        String fullText,
        Integer reasoningStart,
        Integer reasoningEnd) {
}

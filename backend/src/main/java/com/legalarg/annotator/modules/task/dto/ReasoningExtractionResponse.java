package com.legalarg.annotator.modules.task.dto;

import java.util.List;

/**
 * 裁判理由定位结果；start/end 为 fullText 上的绝对偏移（004 AC-03）。
 */
public record ReasoningExtractionResponse(
        int start,
        int end,
        String text,
        List<String> warnings) {
}

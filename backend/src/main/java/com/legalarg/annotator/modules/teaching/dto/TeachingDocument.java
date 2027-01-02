package com.legalarg.annotator.modules.teaching.dto;

import java.util.List;

/**
 * 作业文书与权威预切边界（全文绝对偏移、升序去重）。
 */
public record TeachingDocument(
        String name,
        String fullText,
        int reasoningStart,
        int reasoningEnd,
        List<Integer> precutBoundaries) {
}

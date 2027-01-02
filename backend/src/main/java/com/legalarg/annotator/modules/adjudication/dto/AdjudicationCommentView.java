package com.legalarg.annotator.modules.adjudication.dto;

/**
 * 打回批注读取项（011）。
 */
public record AdjudicationCommentView(
        String id,
        String targetType,
        String targetRef,
        String text,
        String authorId,
        String authorName,
        String createdAt) {
}

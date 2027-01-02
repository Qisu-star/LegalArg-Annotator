package com.legalarg.annotator.modules.adjudication.dto;

/**
 * 两份提交的两两一致率（010 BR-05）。
 */
public record PairwiseConsistencyView(
        String leftVersionId,
        String rightVersionId,
        double score) {
}

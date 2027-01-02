package com.legalarg.annotator.modules.adjudication.dto;

import java.util.List;

/**
 * 011 批注列表响应。
 */
public record AdjudicationCommentsResponse(
        String adjudicationId,
        List<AdjudicationCommentView> comments) {
}

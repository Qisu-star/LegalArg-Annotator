package com.legalarg.annotator.modules.adjudication.dto;

/**
 * 010 确认采纳成功响应。当前实现一次裁定一条 adjudication_version 记录，因此
 * adjudicationId 与 adjudicationVersionId 相同。
 */
public record AdjudicationConfirmResponse(
        String adjudicationId,
        String adjudicationVersionId,
        String status,
        String nextStage,
        String confirmedAt) {
}

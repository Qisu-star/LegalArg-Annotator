package com.legalarg.annotator.modules.adjudication.dto;

import java.util.List;

/**
 * 011 打回/取消/移交的统一操作结果。未使用字段为 null 或空列表。
 */
public record AdjudicationActionResponse(
        String adjudicationId,
        String status,
        String stageStatus,
        String finishedAt,
        String transferredExpertId,
        String transferredAt,
        List<String> commentIds) {
}

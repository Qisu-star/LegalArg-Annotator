package com.legalarg.annotator.common.adjudication;

/**
 * 005 我的任务入口所需的裁定状态摘要（不包含裁定草稿内容）。
 */
public record AdjudicationTaskState(
        String id,
        String taskId,
        String docId,
        String stage,
        String status,
        String adjudicatorId,
        String transferredExpertId) {
}

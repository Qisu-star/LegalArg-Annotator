package com.legalarg.annotator.modules.task.dto;

import java.time.LocalDateTime;

/**
 * 裁定/批注/导出使用的任务、文书与阶段上下文。调用方负责根据 TaskParticipation 与
 * 裁定记录判定具体权限。
 */
public record TaskStageContext(
        TaskParticipation task,
        String docId,
        String docName,
        String fullText,
        int reasoningStart,
        int reasoningEnd,
        String stageRowId,
        String stage,
        String stageStatus,
        boolean stageLocked,
        int adjudicationRound,
        LocalDateTime adjudicationStartedAt) {
}

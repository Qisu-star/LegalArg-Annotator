package com.legalarg.annotator.modules.task.dto;

import java.util.List;

/**
 * 标注模块所需的文书、当前阶段与任务标注员上下文（006/007）。
 */
public record TaskStageAccess(
        String taskId,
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
        List<String> annotatorIds,
        String guideId) {
}

package com.legalarg.annotator.modules.annotation.dto;

/**
 * 标注员进入工作台时读取的本人状态（006 AC-01/AC-07）。
 */
public record AnnotationMineResponse(
        String taskId,
        String docId,
        String stage,
        String stageStatus,
        boolean locked,
        boolean writable,
        WorkbenchDocument document,
        AnnotationDraftView draft,
        AnnotationCuttingVersion currentVersion) {
}

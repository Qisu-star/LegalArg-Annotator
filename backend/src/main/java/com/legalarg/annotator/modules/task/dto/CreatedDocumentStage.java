package com.legalarg.annotator.modules.task.dto;

/**
 * 创建成功后的文书及初始阶段状态（004 AC-04/AC-07）。
 */
public record CreatedDocumentStage(
        String id,
        String name,
        String stage,
        String stageStatus) {
}

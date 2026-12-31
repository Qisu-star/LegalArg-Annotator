package com.legalarg.annotator.modules.task.dto;

import java.util.List;

/**
 * 创建任务响应（004 AC-04/AC-06/AC-07）。
 */
public record CreateTaskResponse(
        String id,
        String name,
        String status,
        List<CreatedDocumentStage> documents,
        List<String> warnings) {
}

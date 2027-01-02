package com.legalarg.annotator.modules.export.dto;

/**
 * 012 导出记录/进度响应；不包含服务器存储路径。downloadable 仅在产物完成且存在时为真。
 */
public record ExportRecordView(
        String id,
        String taskId,
        String format,
        String status,
        int progress,
        String fileName,
        String guideVersion,
        String requestedBy,
        String requestedByName,
        String createdAt,
        String startedAt,
        String completedAt,
        String failureReason,
        boolean downloadable) {
}

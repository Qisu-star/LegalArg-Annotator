package com.legalarg.annotator.modules.task.dto;

/**
 * 管理员任务列表中的导出记录摘要（005）；不含文件内容或下载地址。
 */
public record ExportBrief(
        String format,
        String status,
        String createdAt) {
}

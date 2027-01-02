package com.legalarg.annotator.common.export;

/**
 * 管理员任务管理列表中的导出记录摘要（只含元数据，不含文件/下载地址）。
 */
public record ExportSummaryItem(
        String format,
        String status,
        String createdAt) {
}

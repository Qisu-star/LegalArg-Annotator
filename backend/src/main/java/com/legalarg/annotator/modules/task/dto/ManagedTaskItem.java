package com.legalarg.annotator.modules.task.dto;

import java.util.List;

/**
 * 管理员任务管理列表项（005 AC-03）；只含元数据，不含文书/标注/裁定内容或下载地址。
 */
public record ManagedTaskItem(
        String id,
        String name,
        String creator,
        List<String> annotators,
        String adjudicator,
        String expert,
        String status,
        String createdAt,
        List<ExportBrief> exports) {
}

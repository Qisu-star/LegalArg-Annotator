package com.legalarg.annotator.modules.task.dto;

import java.util.List;

/**
 * 管理员任务管理分页结果（005 BR-04）。
 */
public record ManagedTaskPage(
        List<ManagedTaskItem> items,
        long total,
        int page,
        int pageSize) {
}

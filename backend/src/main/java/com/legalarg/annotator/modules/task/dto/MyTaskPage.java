package com.legalarg.annotator.modules.task.dto;

import java.util.List;

/**
 * “我的任务”分页结果（005 BR-04）。
 */
public record MyTaskPage(
        List<MyTaskItem> items,
        long total,
        int page,
        int pageSize) {
}

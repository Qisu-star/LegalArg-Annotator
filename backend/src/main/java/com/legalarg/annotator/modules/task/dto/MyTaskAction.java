package com.legalarg.annotator.modules.task.dto;

/**
 * “我的任务”入口（005 AC-05）；不可用入口必须给出可读原因。
 */
public record MyTaskAction(
        String key,
        String label,
        boolean enabled,
        String reason) {
}

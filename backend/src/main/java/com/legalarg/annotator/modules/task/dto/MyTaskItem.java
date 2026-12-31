package com.legalarg.annotator.modules.task.dto;

import java.util.List;

/**
 * “我的任务”列表项（005）。
 */
public record MyTaskItem(
        String id,
        String name,
        String creator,
        String participants,
        List<String> roles,
        String status,
        String stageSummary,
        String updatedAt,
        List<MyTaskAction> actions) {
}

package com.legalarg.annotator.modules.task.dto;

/**
 * “我的任务”入口（005 AC-05）；不可用入口必须给出可读原因。
 */
public record MyTaskAction(
        String key,
        String label,
        boolean enabled,
        String reason,
        String stage,
        String docId,
        String adjudicationId) {

    /** 结果/导出等不需要定位文书与阶段的入口保持兼容。 */
    public MyTaskAction(String key, String label, boolean enabled, String reason) {
        this(key, label, enabled, reason, null, null, null);
    }

    /** 标注入口等只需要定位文书与阶段的入口保持兼容。 */
    public MyTaskAction(String key, String label, boolean enabled, String reason, String stage, String docId) {
        this(key, label, enabled, reason, stage, docId, null);
    }
}

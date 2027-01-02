package com.legalarg.annotator.common.annotation;

import java.time.LocalDateTime;

/**
 * 已确认阶段快照（裁定模块实现、标注/导出模块读取）。
 */
public record ConfirmedStageSnapshotView(
        String versionId,
        String taskId,
        String docId,
        String stage,
        String snapshotJson,
        LocalDateTime confirmedAt) {
}

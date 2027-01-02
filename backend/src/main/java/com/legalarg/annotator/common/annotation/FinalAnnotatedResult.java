package com.legalarg.annotator.common.annotation;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 一份文书已经确认的最终关系结果（012 只读取最终裁定版本，不读取提交/草稿）。
 */
public record FinalAnnotatedResult(
        String versionId,
        String taskId,
        String docId,
        String stage,
        String snapshotJson,
        LocalDateTime confirmedAt,
        List<SourceMappingData> sourceMappings) {
}

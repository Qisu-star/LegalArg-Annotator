package com.legalarg.annotator.modules.export.dto;

import java.util.List;

/**
 * 任务最终结果（012）。仅任务完成后对参与者返回，包含指南版本信息与全部文书的最终裁定版本。
 */
public record TaskResultView(
        String taskId,
        String taskName,
        String status,
        String completedAt,
        GuideVersionView guide,
        List<DocumentResultView> documents) {
}

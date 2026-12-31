package com.legalarg.annotator.modules.task.dto;

import java.util.List;

/**
 * 创建任务请求（004）。documents 至少一份；annotatorIds 至少包含两个不同用户。
 */
public record CreateTaskRequest(
        String name,
        String guideId,
        List<CreateTaskDocument> documents,
        List<String> annotatorIds,
        String adjudicatorId,
        String expertId) {
}

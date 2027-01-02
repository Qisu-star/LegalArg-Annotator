package com.legalarg.annotator.modules.teaching.dto;

/**
 * 学生提交作业请求（015）；requestId 为 JSON 请求体字段（D-03）。
 */
public record HomeworkSubmissionRequest(
        String requestId,
        TeachingAnswer answer) {
}

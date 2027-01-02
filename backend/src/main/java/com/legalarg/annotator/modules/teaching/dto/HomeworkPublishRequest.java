package com.legalarg.annotator.modules.teaching.dto;

/**
 * 教师发布作业请求（014）。
 */
public record HomeworkPublishRequest(
        String title,
        String type,
        String guideId,
        TeachingDocumentInput document,
        TeachingAnswer answer) {
}

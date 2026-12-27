package com.legalarg.annotator.modules.guide.dto;

public record GuideSummary(
        String id, String name, String version, boolean used, String createdBy,
        String createdAt, String summary) {
}

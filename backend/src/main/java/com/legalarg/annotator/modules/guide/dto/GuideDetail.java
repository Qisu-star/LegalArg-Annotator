package com.legalarg.annotator.modules.guide.dto;

import java.util.List;

public record GuideDetail(
        String id, String name, String version, boolean used, String createdBy,
        String createdAt, String summary, String content, List<String> tags) {
}

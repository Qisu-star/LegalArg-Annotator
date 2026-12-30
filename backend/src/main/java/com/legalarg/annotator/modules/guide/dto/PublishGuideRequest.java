package com.legalarg.annotator.modules.guide.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;

public record PublishGuideRequest(
        @NotBlank(message = "指南名称不能为空") String name,
        @NotBlank(message = "版本号不能为空") String version,
        @NotBlank(message = "指南全文不能为空") String content,
        @NotEmpty(message = "标签体系不能为空") List<String> tags,
        String sourceFileName) {
}

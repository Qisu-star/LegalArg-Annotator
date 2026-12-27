package com.legalarg.annotator.modules.guide.dto;

import jakarta.validation.constraints.NotBlank;

public record ExtractGuideRequest(@NotBlank(message = "指南文本不能为空") String content) {
}

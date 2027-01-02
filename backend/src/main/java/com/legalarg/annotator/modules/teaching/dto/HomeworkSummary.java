package com.legalarg.annotator.modules.teaching.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;

/**
 * 作业列表项；按角色返回教师字段（submittedCount）或学生字段（submitted/score）。
 */
public record HomeworkSummary(
        String id,
        String title,
        String type,
        String status,
        String createdAt,
        String guideName,
        String guideVersion,
        @JsonInclude(JsonInclude.Include.NON_NULL) Integer submittedCount,
        @JsonInclude(JsonInclude.Include.NON_NULL) Boolean submitted,
        BigDecimal score) {
}

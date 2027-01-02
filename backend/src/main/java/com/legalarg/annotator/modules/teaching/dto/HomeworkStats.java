package com.legalarg.annotator.modules.teaching.dto;

import java.math.BigDecimal;

/**
 * 作业聚合统计（016）：不包含学生身份、作答等任何明细。
 */
public record HomeworkStats(
        String homeworkId,
        String title,
        String type,
        int submittedCount,
        BigDecimal averageScore) {
}

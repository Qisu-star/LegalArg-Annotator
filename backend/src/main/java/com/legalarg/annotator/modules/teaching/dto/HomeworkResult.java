package com.legalarg.annotator.modules.teaching.dto;

import java.math.BigDecimal;

/**
 * 学生本人结果（015）：参考答案、本人作答与首次提交持久化的正确率。
 */
public record HomeworkResult(
        String homeworkId,
        String type,
        BigDecimal score,
        String submittedAt,
        TeachingAnswer referenceAnswer,
        TeachingAnswer studentAnswer) {
}

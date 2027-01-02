package com.legalarg.annotator.modules.teaching.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * 作业详情；教师含 referenceAnswer，学生不含（参考答案只在成功提交后的结果接口返回）。
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record HomeworkDetail(
        String id,
        String title,
        String type,
        String status,
        String createdAt,
        HomeworkGuide guide,
        TeachingDocument document,
        List<TeachingElement> elements,
        TeachingAnswer referenceAnswer,
        Boolean submitted) {
}

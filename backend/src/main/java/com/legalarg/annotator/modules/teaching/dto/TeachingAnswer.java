package com.legalarg.annotator.modules.teaching.dto;

import java.util.List;

/**
 * 教学参考答案/学生作答（命题要素 + 关系集合）。
 */
public record TeachingAnswer(
        List<TeachingElement> elements,
        List<TeachingRelation> relations) {
}

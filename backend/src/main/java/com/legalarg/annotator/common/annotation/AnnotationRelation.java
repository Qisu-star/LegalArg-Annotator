package com.legalarg.annotator.common.annotation;

import java.util.List;

/**
 * 关系定义（009）：关系 key 在作业/版本内唯一，kind 为 S/A/J/M/I。
 */
public record AnnotationRelation(String key, String kind, List<AnnotationRelationOperand> operands) {
}

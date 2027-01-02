package com.legalarg.annotator.modules.teaching.dto;

import java.util.List;

/**
 * 教学关系作答（009/014/015）。
 */
public record TeachingRelation(
        String key,
        String kind,
        List<TeachingRelationOperand> operands) {
}

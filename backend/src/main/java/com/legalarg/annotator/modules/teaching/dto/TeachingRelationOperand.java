package com.legalarg.annotator.modules.teaching.dto;

/**
 * 教学关系操作数引用（009/014/015）：kind 为 element 或 relation。
 */
public record TeachingRelationOperand(String kind, String key) {
}

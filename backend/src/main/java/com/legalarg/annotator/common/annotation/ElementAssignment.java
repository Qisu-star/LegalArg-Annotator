package com.legalarg.annotator.common.annotation;

/**
 * 要素版本的标签分配（008）：元素 key 必须是统一切割快照中的单元 key。
 */
public record ElementAssignment(String key, String primaryTag, String subType) {
}

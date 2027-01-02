package com.legalarg.annotator.modules.teaching.dto;

/**
 * 教学要素作答/参考答案要素（014/015）：区间为全文绝对 UTF-16 偏移，半开 [start, end)。
 */
public record TeachingElement(
        String key,
        Integer start,
        Integer end,
        String primaryTag,
        String subType) {
}

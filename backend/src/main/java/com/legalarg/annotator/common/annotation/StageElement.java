package com.legalarg.annotator.common.annotation;

/**
 * 已确认要素快照中的要素（009 关系阶段的只读输入）。
 *
 * <p>key 同时是统一切割单元 key；序号按位置派生。</p>
 */
public record StageElement(
        String key,
        int seq,
        int start,
        int end,
        String primaryTag,
        String subType) {
}

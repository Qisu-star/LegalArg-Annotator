package com.legalarg.annotator.common.annotation;

/**
 * 统一切割/提交版本中的切割单元（内部跨模块读取模型）。
 *
 * <p>{@code key} 是该切割单元在对应版本/快照内的稳定标识；009 要素的稳定 key
 * 直接使用统一切割单元 key。</p>
 */
public record StageCuttingUnit(String key, int seq, int start, int end) {
}

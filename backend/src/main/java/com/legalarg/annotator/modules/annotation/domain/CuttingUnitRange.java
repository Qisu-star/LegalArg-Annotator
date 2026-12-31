package com.legalarg.annotator.modules.annotation.domain;

/**
 * 切割单元区间；start/end 为文书全文的绝对偏移。
 */
public record CuttingUnitRange(Integer start, Integer end) {
}

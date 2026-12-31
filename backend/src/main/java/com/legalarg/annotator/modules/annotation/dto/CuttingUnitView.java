package com.legalarg.annotator.modules.annotation.dto;

/**
 * 返回给工作台的切割单元（草稿或版本）；区间为全文绝对偏移。
 */
public record CuttingUnitView(Integer start, Integer end) {
}

package com.legalarg.annotator.modules.adjudication.dto;

/**
 * 裁定拼装结果中的切割单元（010）；最终 confirmed 快照中另由服务端生成稳定 key。
 */
public record AdjudicationCuttingUnit(int start, int end) {
}

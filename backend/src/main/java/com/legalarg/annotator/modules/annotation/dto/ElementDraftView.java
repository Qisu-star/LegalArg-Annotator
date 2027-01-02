package com.legalarg.annotator.modules.annotation.dto;

import com.legalarg.annotator.common.annotation.ElementAssignment;
import java.util.List;

/**
 * 要素草稿响应（008）：仅返回已分配情况，边界和顺序从统一快照读取。
 */
public record ElementDraftView(List<ElementAssignment> elements, String updatedAt) {
}

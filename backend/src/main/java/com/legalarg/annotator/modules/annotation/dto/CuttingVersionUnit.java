package com.legalarg.annotator.modules.annotation.dto;

/**
 * 已提交切割版本的单元；seq 从 1 开始。
 */
public record CuttingVersionUnit(Integer start, Integer end, Integer seq) {
}

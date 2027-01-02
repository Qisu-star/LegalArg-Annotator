package com.legalarg.annotator.common.annotation;

import java.util.List;

/**
 * 切割提交版本内容（模块间读取模型）。
 */
public record SubmittedCuttingContent(List<StageCuttingUnit> units) {

    public SubmittedCuttingContent {
        units = units == null ? List.of() : List.copyOf(units);
    }
}

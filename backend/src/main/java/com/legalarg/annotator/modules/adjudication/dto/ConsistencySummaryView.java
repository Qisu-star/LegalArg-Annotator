package com.legalarg.annotator.modules.adjudication.dto;

import java.util.List;

/**
 * 阶段一致率汇总。成绩为 null 表示不足两份有效提交、未进行两两比较；
 * false 仅出现在切割阶段且最小值未严格超过 0.80 时。
 */
public record ConsistencySummaryView(
        int submissionCount,
        List<PairwiseConsistencyView> pairwise,
        Double minimum,
        Double average,
        Boolean cuttingThresholdMet) {
}

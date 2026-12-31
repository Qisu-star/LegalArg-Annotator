package com.legalarg.annotator.modules.annotation.domain;

import java.util.List;

/**
 * 切割阶段领域规则（006 BR-09 / 007 BR-02–BR-04）。
 *
 * <p>草稿允许不完整，但每个区间必须合法、位于裁判理由范围内、按顺序且不重叠；提交还要求
 * 所有区间首尾相接并恰好覆盖裁判理由范围（无损）。错误消息携带单元序号与偏移，便于定位。</p>
 */
public final class CuttingValidator {

    private CuttingValidator() {
    }

    public static void validateDraft(
            List<CuttingUnitRange> units,
            int fullTextLength,
            int reasoningStart,
            int reasoningEnd) {
        if (units == null) {
            throw new CuttingValidationException("切割单元列表不能为空");
        }
        validateStructure(units, fullTextLength, reasoningStart, reasoningEnd);
    }

    public static void validateSubmit(
            List<CuttingUnitRange> units,
            int fullTextLength,
            int reasoningStart,
            int reasoningEnd) {
        if (units == null || units.isEmpty()) {
            throw new CuttingValidationException("提交至少需要一个切割单元");
        }
        validateStructure(units, fullTextLength, reasoningStart, reasoningEnd);

        if (units.get(0).start() != reasoningStart) {
            throw new CuttingValidationException(
                    "切割单元必须从裁判理由起点 " + reasoningStart
                            + " 开始（实际起点 " + units.get(0).start() + "）");
        }
        int expectedStart = reasoningStart;
        for (int index = 0; index < units.size(); index++) {
            CuttingUnitRange unit = units.get(index);
            if (unit.start() != expectedStart) {
                throw new CuttingValidationException(
                        "第 " + (index + 1) + " 个切割单元与上一单元不连续（遗漏或重叠，期望起点 "
                                + expectedStart + "，实际起点 " + unit.start() + "）");
            }
            expectedStart = unit.end();
        }
        if (expectedStart != reasoningEnd) {
            throw new CuttingValidationException(
                    "切割单元未覆盖裁判理由终点 " + reasoningEnd
                            + "（遗漏，实际结束 " + expectedStart + "）");
        }
    }

    private static void validateStructure(
            List<CuttingUnitRange> units,
            int fullTextLength,
            int reasoningStart,
            int reasoningEnd) {
        int previousEnd = reasoningStart;
        for (int index = 0; index < units.size(); index++) {
            CuttingUnitRange unit = units.get(index);
            String position = "第 " + (index + 1) + " 个切割单元";
            if (unit == null || unit.start() == null || unit.end() == null) {
                throw new CuttingValidationException(position + "缺少起止位置");
            }
            int start = unit.start();
            int end = unit.end();
            if (start < 0 || end > fullTextLength || start >= end) {
                throw new CuttingValidationException(
                        position + "越界或为空（start=" + start + ", end=" + end + "）");
            }
            if (start < reasoningStart || end > reasoningEnd) {
                throw new CuttingValidationException(
                        position + "超出裁判理由范围（start=" + start + ", end=" + end
                                + "，允许范围 " + reasoningStart + "–" + reasoningEnd + "）");
            }
            if (index > 0 && start < previousEnd) {
                throw new CuttingValidationException(
                        position + "与上一单元重叠或顺序错误（上一结束=" + previousEnd
                                + ", 本开始=" + start + "）");
            }
            previousEnd = end;
        }
    }
}

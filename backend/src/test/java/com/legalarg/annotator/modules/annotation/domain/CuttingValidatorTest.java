package com.legalarg.annotator.modules.annotation.domain;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class CuttingValidatorTest {

    private static final int FULL_LENGTH = 40;
    private static final int RANGE_START = 10;
    private static final int RANGE_END = 30;

    @Test
    @DisplayName("007 AC-03 首尾相接且覆盖裁判理由即通过提交校验")
    void acceptsLosslessSubmit() {
        assertDoesNotThrow(() -> CuttingValidator.validateSubmit(
                List.of(range(10, 18), range(18, 30)), FULL_LENGTH, RANGE_START, RANGE_END));
    }

    @Test
    @DisplayName("007 AC-04 遗漏、重叠、越界与顺序错误均拒绝并带位置")
    void rejectsLossySubmit() {
        CuttingValidationException gap = assertThrows(CuttingValidationException.class,
                () -> CuttingValidator.validateSubmit(
                        List.of(range(10, 18), range(19, 30)), FULL_LENGTH, RANGE_START, RANGE_END));
        assertTrue(gap.getMessage().contains("19"));

        CuttingValidationException overlap = assertThrows(CuttingValidationException.class,
                () -> CuttingValidator.validateSubmit(
                        List.of(range(10, 20), range(18, 30)), FULL_LENGTH, RANGE_START, RANGE_END));
        assertTrue(overlap.getMessage().contains("18"));

        CuttingValidationException outOfBounds = assertThrows(CuttingValidationException.class,
                () -> CuttingValidator.validateSubmit(
                        List.of(range(10, 18), range(18, 31)), FULL_LENGTH, RANGE_START, RANGE_END));
        assertTrue(outOfBounds.getMessage().contains("31"));

        CuttingValidationException missingStart = assertThrows(CuttingValidationException.class,
                () -> CuttingValidator.validateSubmit(
                        List.of(range(11, 18), range(18, 30)), FULL_LENGTH, RANGE_START, RANGE_END));
        assertTrue(missingStart.getMessage().contains("起点 10"));

        CuttingValidationException missingEnd = assertThrows(CuttingValidationException.class,
                () -> CuttingValidator.validateSubmit(
                        List.of(range(10, 18), range(18, 29)), FULL_LENGTH, RANGE_START, RANGE_END));
        assertTrue(missingEnd.getMessage().contains("终点 30"));
    }

    @Test
    @DisplayName("007 AC-04 空单元、空列表与超出裁判理由范围被拒绝")
    void rejectsEmptyAndIllegalUnits() {
        assertThrows(CuttingValidationException.class,
                () -> CuttingValidator.validateSubmit(List.of(), FULL_LENGTH, RANGE_START, RANGE_END));
        assertThrows(CuttingValidationException.class,
                () -> CuttingValidator.validateSubmit(
                        List.of(range(10, 10), range(10, 30)), FULL_LENGTH, RANGE_START, RANGE_END));
        assertThrows(CuttingValidationException.class,
                () -> CuttingValidator.validateSubmit(
                        List.of(range(5, 30)), FULL_LENGTH, RANGE_START, RANGE_END));
    }

    @Test
    @DisplayName("006 BR-03 草稿可以不完整但区间必须合法且不重叠")
    void validatesIncompleteDraft() {
        assertDoesNotThrow(() -> CuttingValidator.validateDraft(
                List.of(range(10, 18)), FULL_LENGTH, RANGE_START, RANGE_END));
        assertDoesNotThrow(() -> CuttingValidator.validateDraft(
                List.of(range(10, 18), range(22, 30)), FULL_LENGTH, RANGE_START, RANGE_END));
        assertDoesNotThrow(() -> CuttingValidator.validateDraft(
                List.of(), FULL_LENGTH, RANGE_START, RANGE_END));

        assertThrows(CuttingValidationException.class,
                () -> CuttingValidator.validateDraft(
                        List.of(range(10, 20), range(18, 30)), FULL_LENGTH, RANGE_START, RANGE_END));
        assertThrows(CuttingValidationException.class,
                () -> CuttingValidator.validateDraft(
                        List.of(range(0, 10)), FULL_LENGTH, RANGE_START, RANGE_END));
    }

    @Test
    @DisplayName("007 连续单元的顺序与 seq 使用请求数组顺序")
    void keepsArrayOrder() {
        assertDoesNotThrow(() -> CuttingValidator.validateSubmit(
                List.of(range(10, 12), range(12, 20), range(20, 30)), FULL_LENGTH, RANGE_START, RANGE_END));
    }

    private static CuttingUnitRange range(int start, int end) {
        return new CuttingUnitRange(start, end);
    }
}

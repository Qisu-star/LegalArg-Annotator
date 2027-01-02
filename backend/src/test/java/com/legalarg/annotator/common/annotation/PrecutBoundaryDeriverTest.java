package com.legalarg.annotator.common.annotation;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class PrecutBoundaryDeriverTest {

    @Test
    @DisplayName("014 预切边界按句号/分号派生，逗号不产生边界，使用全文绝对偏移")
    void derivesPrimaryBoundariesWithAbsoluteOffsets() {
        List<Integer> boundaries = PrecutBoundaryDeriver.derivePrimaryBoundaries("甲。乙，丙；丁", 10);
        assertEquals(List.of(12, 16), boundaries);
        assertEquals(List.of(), PrecutBoundaryDeriver.derivePrimaryBoundaries("甲，乙", 0));
    }

    @Test
    @DisplayName("014 引号内的句号/分号不产生预切边界")
    void ignoresBoundariesInsideQuotes() {
        assertEquals(List.of(7, 9), PrecutBoundaryDeriver.derivePrimaryBoundaries("“甲。乙”丙；丁。", 0));
        assertEquals(List.of(7), PrecutBoundaryDeriver.derivePrimaryBoundaries("\"a;b\"c;", 0));
        assertEquals(List.of(2, 4, 6), PrecutBoundaryDeriver.derivePrimaryBoundaries("甲。乙;丙。", 0));
    }

    @Test
    @DisplayName("014 只保留裁判理由范围内（不含起止端点）的预切边界")
    void keepsBoundariesStrictlyInsideReasoningRange() {
        assertEquals(List.of(4), PrecutBoundaryDeriver.deriveForRange("abc。def。ghi", 0, 8));
        assertEquals(List.of(), PrecutBoundaryDeriver.deriveForRange("abc。def。ghi", 4, 8));
    }
}

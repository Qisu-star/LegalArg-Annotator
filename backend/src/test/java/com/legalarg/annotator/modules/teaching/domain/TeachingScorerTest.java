package com.legalarg.annotator.modules.teaching.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.legalarg.annotator.modules.teaching.dto.TeachingAnswer;
import com.legalarg.annotator.modules.teaching.dto.TeachingElement;
import com.legalarg.annotator.modules.teaching.dto.TeachingRelation;
import com.legalarg.annotator.modules.teaching.dto.TeachingRelationOperand;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class TeachingScorerTest {

    private static TeachingElement element(String key, int start, int end, String primary, String subType) {
        return new TeachingElement(key, start, end, primary, subType);
    }

    private static TeachingRelation relation(
            String key, String kind, TeachingRelationOperand... operands) {
        return new TeachingRelation(key, kind, List.of(operands));
    }

    private static TeachingRelationOperand elementRef(String key) {
        return new TeachingRelationOperand("element", key);
    }

    private static TeachingRelationOperand relationRef(String key) {
        return new TeachingRelationOperand("relation", key);
    }

    private static TeachingAnswer answer(List<TeachingElement> elements, List<TeachingRelation> relations) {
        return new TeachingAnswer(elements, relations);
    }

    @Test
    @DisplayName("015 BR-07/AC-09 命题：2 个参考答案要素，1 个一致 + 1 个多出 → 1/(2+1)=0.3333")
    void scoresElementAnswer() {
        TeachingAnswer reference = answer(List.of(
                element("r1", 0, 4, "GM", "GM-L"),
                element("r2", 4, 8, "SM", "SM")), List.of());
        TeachingAnswer student = answer(List.of(
                element("s1", 0, 4, "GM", "GM-L"),
                element("s2", 8, 12, "SF", null)), List.of());
        assertEquals(new BigDecimal("0.3333"), TeachingScorer.scoreElement(reference, student));
    }

    @Test
    @DisplayName("015 BR-07 命题：标签不同不算交集且计入多出；全部一致为 1；空集边界")
    void scoresElementDifferencesAndBoundaries() {
        TeachingAnswer reference = answer(List.of(
                element("r1", 0, 4, "GM", "GM-L"),
                element("r2", 4, 8, "SM", "SM")), List.of());
        TeachingAnswer allMatch = answer(List.of(
                element("s1", 0, 4, "GM", "GM-L"),
                element("s2", 4, 8, "SM", "SM")), List.of());
        assertEquals(new BigDecimal("1.0000"), TeachingScorer.scoreElement(reference, allMatch));

        TeachingAnswer tagChanged = answer(List.of(
                element("s1", 0, 4, "GM", "GM-I"),
                element("s2", 4, 8, "SM", "SM"),
                element("s3", 8, 12, "GF", null)), List.of());
        // 交集 1（s2），多出 2（s1 标签不同 + s3），分母 2 + 2 = 4
        assertEquals(new BigDecimal("0.2500"), TeachingScorer.scoreElement(reference, tagChanged));

        assertEquals(new BigDecimal("1.0000"),
                TeachingScorer.scoreElement(answer(List.of(), List.of()), answer(List.of(), List.of())));
        assertEquals(new BigDecimal("0.0000"),
                TeachingScorer.scoreElement(reference, answer(List.of(), List.of())));
        assertEquals(new BigDecimal("0.0000"),
                TeachingScorer.scoreElement(answer(List.of(), List.of()), allMatch));
    }

    @Test
    @DisplayName("015 BR-07/AC-09 关系：规范化集合 Jaccard 为 1/3，J 无序但 S 保方向")
    void scoresRelationAnswer() {
        List<TeachingElement> elements = List.of(
                element("e1", 0, 4, "GM", "GM-L"),
                element("e2", 4, 8, "SM", "SM"),
                element("e3", 8, 12, "SF", null));
        TeachingAnswer reference = answer(elements, List.of(
                relation("r1", "S", elementRef("e3"), elementRef("e2")),
                relation("r2", "S", elementRef("e1"), elementRef("e2"))));
        TeachingAnswer student = answer(elements, List.of(
                relation("s1", "S", elementRef("e3"), elementRef("e2")),
                relation("s2", "J", elementRef("e1"), elementRef("e3"))));
        assertEquals(new BigDecimal("0.3333"), TeachingScorer.scoreRelation(reference, student));

        TeachingAnswer jReversed = answer(elements, List.of(
                relation("s1", "J", elementRef("e3"), elementRef("e1"))));
        TeachingAnswer jNormal = answer(elements, List.of(
                relation("s1", "J", elementRef("e1"), elementRef("e3"))));
        assertEquals(new BigDecimal("1.0000"), TeachingScorer.scoreRelation(jNormal, jReversed));

        TeachingAnswer sReversed = answer(elements, List.of(
                relation("s1", "S", elementRef("e2"), elementRef("e1"))));
        TeachingAnswer sNormal = answer(elements, List.of(
                relation("s1", "S", elementRef("e1"), elementRef("e2"))));
        assertEquals(new BigDecimal("0.0000"), TeachingScorer.scoreRelation(sNormal, sReversed));
    }

    @Test
    @DisplayName("015 BR-07 关系：双空为 1.0，任一空另一非空为 0.0，重复关系按集合去重")
    void scoresRelationBoundaries() {
        List<TeachingElement> elements = List.of(
                element("e1", 0, 4, "GM", "GM-L"),
                element("e2", 4, 8, "SM", "SM"));
        TeachingAnswer empty = answer(elements, List.of());
        assertEquals(new BigDecimal("1.0000"), TeachingScorer.scoreRelation(empty, empty));
        TeachingAnswer nonEmpty = answer(elements, List.of(
                relation("r1", "J", elementRef("e1"), elementRef("e2"))));
        assertEquals(new BigDecimal("0.0000"), TeachingScorer.scoreRelation(empty, nonEmpty));
        assertEquals(new BigDecimal("0.0000"), TeachingScorer.scoreRelation(nonEmpty, empty));

        TeachingAnswer duplicated = answer(elements, List.of(
                relation("s1", "J", elementRef("e1"), elementRef("e2")),
                relation("s2", "J", elementRef("e2"), elementRef("e1"))));
        assertEquals(new BigDecimal("1.0000"),
                TeachingScorer.scoreRelation(nonEmpty, duplicated));
    }

    @Test
    @DisplayName("015 BR-07 嵌套规范化与四位 HALF_UP 舍入")
    void scoresNestedRelationsAndRounding() {
        List<TeachingElement> elements = List.of(
                element("e1", 0, 4, "GM", "GM-L"),
                element("e2", 4, 8, "SM", "SM"));
        TeachingAnswer reference = answer(elements, List.of(
                relation("r1", "J", elementRef("e2"), elementRef("e1")),
                relation("r2", "I", relationRef("r1"), elementRef("e2"))));
        TeachingAnswer student = answer(elements, List.of(
                relation("s1", "I", elementRef("e2"), relationRef("s0")),
                relation("s0", "J", elementRef("e1"), elementRef("e2"))));
        // s0 在 s1 之前声明；s1 引用 s0，二者规范化后与参考答案表达式集合一致
        assertEquals(new BigDecimal("1.0000"), TeachingScorer.scoreRelation(reference, student));

        TeachingAnswer twoOfThree = answer(elements, List.of(
                relation("s1", "I", elementRef("e2"), relationRef("s0")),
                relation("s0", "J", elementRef("e1"), elementRef("e2")),
                relation("s2", "S", elementRef("e1"), elementRef("e2"))));
        TeachingAnswer three = answer(elements, List.of(
                relation("r1", "J", elementRef("e2"), elementRef("e1")),
                relation("r2", "I", relationRef("r1"), elementRef("e2")),
                relation("r3", "S", elementRef("e1"), elementRef("e2"))));
        TeachingAnswer onlyTwo = answer(elements, List.of(
                relation("a1", "J", elementRef("e1"), elementRef("e2")),
                relation("a2", "I", relationRef("a1"), elementRef("e2"))));
        assertEquals(new BigDecimal("0.6667"), TeachingScorer.scoreRelation(three, onlyTwo));
    }
}

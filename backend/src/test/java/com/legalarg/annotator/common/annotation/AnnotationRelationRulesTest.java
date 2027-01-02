package com.legalarg.annotator.common.annotation;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class AnnotationRelationRulesTest {

    private static final Set<String> ELEMENTS = Set.of("e1", "e2", "e3", "e4", "e5", "e6", "e8", "e10");

    private static AnnotationRelationOperand element(String key) {
        return new AnnotationRelationOperand("element", key);
    }

    private static AnnotationRelationOperand relation(String key) {
        return new AnnotationRelationOperand("relation", key);
    }

    private static AnnotationRelation rel(String key, String kind, AnnotationRelationOperand... operands) {
        return new AnnotationRelation(key, kind, List.of(operands));
    }

    @Test
    @DisplayName("009 BR-03 S/A/M 恰好 2 个操作数，J/I 至少 2 个；重复操作数与非法类型被拒绝")
    void validatesKindsAndArity() {
        assertDoesNotThrow(() -> AnnotationRelationRules.validate(
                List.of(rel("r1", "S", element("e1"), element("e2")),
                        rel("r2", "A", element("e1"), element("e2")),
                        rel("r3", "M", element("e2"), element("e1")),
                        rel("r4", "J", element("e1"), element("e2")),
                        rel("r5", "I", element("e1"), element("e2"), element("e3"))),
                ELEMENTS));
        assertThrows(AnnotationRuleException.class, () -> AnnotationRelationRules.validate(
                List.of(rel("r1", "S", element("e1"))), ELEMENTS));
        assertThrows(AnnotationRuleException.class, () -> AnnotationRelationRules.validate(
                List.of(rel("r1", "S", element("e1"), element("e2"), element("e3"))), ELEMENTS));
        assertThrows(AnnotationRuleException.class, () -> AnnotationRelationRules.validate(
                List.of(rel("r1", "J", element("e1"))), ELEMENTS));
        assertThrows(AnnotationRuleException.class, () -> AnnotationRelationRules.validate(
                List.of(rel("r1", "I", element("e1"), element("e1"))), ELEMENTS));
        assertThrows(AnnotationRuleException.class, () -> AnnotationRelationRules.validate(
                List.of(rel("r1", "X", element("e1"), element("e2"))), ELEMENTS));
    }

    @Test
    @DisplayName("009 BR-02 关系只能引用同集合要素或此前已建立的关系，拒绝自引用与悬空引用")
    void validatesReferencesAndOrder() {
        assertDoesNotThrow(() -> AnnotationRelationRules.validate(
                List.of(rel("r1", "J", element("e1"), element("e2")),
                        rel("r2", "M", relation("r1"), element("e3"))),
                ELEMENTS));
        assertThrows(AnnotationRuleException.class, () -> AnnotationRelationRules.validate(
                List.of(rel("r1", "S", element("e1"), element("missing"))), ELEMENTS));
        assertThrows(AnnotationRuleException.class, () -> AnnotationRelationRules.validate(
                List.of(rel("r1", "S", element("e1"), relation("r2")),
                        rel("r2", "S", element("e2"), element("e3"))),
                ELEMENTS));
        assertThrows(AnnotationRuleException.class, () -> AnnotationRelationRules.validate(
                List.of(rel("r1", "S", element("e1"), relation("r1"))), ELEMENTS));
        assertThrows(AnnotationRuleException.class, () -> AnnotationRelationRules.validate(
                List.of(rel("r1", "S", element("e1"), relation("missing"))), ELEMENTS));
        assertThrows(AnnotationRuleException.class, () -> AnnotationRelationRules.validate(
                List.of(rel("r1", "S", element("e1"), element("e2")),
                        rel("r1", "S", element("e2"), element("e1"))),
                ELEMENTS));
    }

    @Test
    @DisplayName("009 BR-03/BR-04 S 保留方向，J 规范化后按最小要素序号排序，P10 排在 P2 之后")
    void normalizesUnorderedOperandsByElementOrdinal() {
        List<String> orderedElements = List.of("e1", "e2", "e3", "e4", "e5", "e6", "e8", "e10");
        List<AnnotationRelation> relations = List.of(
                rel("r1", "S", element("e2"), element("e1")),
                rel("r2", "J", element("e10"), element("e2")),
                rel("r3", "I", element("e8"), element("e3"), element("e1")));
        Map<String, String> original = AnnotationRelationRules.expressions(relations, orderedElements, false);
        Map<String, String> normalized = AnnotationRelationRules.expressions(relations, orderedElements, true);
        assertEquals("S(P2, P1)", original.get("r1"));
        assertEquals("S(P2, P1)", normalized.get("r1"));
        assertEquals("J(P8, P2)", original.get("r2"));
        assertEquals("J(P2, P8)", normalized.get("r2"));
        assertEquals("I(P1, P3, P7)", normalized.get("r3"));
    }

    @Test
    @DisplayName("009 BR-04/AC-04/AC-05 嵌套关系递归规范化并对相同最小序号使用稳定次序")
    void normalizesNestedRelationsRecursively() {
        List<String> orderedElements = List.of("e1", "e2", "e3", "e4", "e5");
        List<AnnotationRelation> relations = List.of(
                rel("r1", "J", element("e2"), element("e1")),
                rel("r2", "I", relation("r1"), element("e2")),
                rel("r3", "S", element("e3"), relation("r1")),
                rel("r4", "J", relation("r3"), relation("r1")));
        Map<String, String> normalized = AnnotationRelationRules.expressions(relations, orderedElements, true);
        assertEquals("J(P1, P2)", normalized.get("r1"));
        // r1 与 P2 的最小要素序号都是 1，按规范化表达式稳定排序：J(...) 在 P2 之前
        assertEquals("I(J(P1, P2), P2)", normalized.get("r2"));
        assertEquals("S(P3, J(P1, P2))", normalized.get("r3"));
        assertEquals("J(J(P1, P2), S(P3, J(P1, P2)))", normalized.get("r4"));
    }

    @Test
    @DisplayName("015 BR-07 规范化表达式集合可用于 Jaccard 判对，重复关系按集合去重")
    void buildsNormalizedExpressionSet() {
        List<String> orderedElements = List.of("e1", "e2", "e3");
        List<AnnotationRelation> relations = new ArrayList<>();
        relations.add(rel("r1", "J", element("e2"), element("e1")));
        relations.add(rel("r2", "J", element("e1"), element("e2")));
        Set<String> set = AnnotationRelationRules.normalizedExpressionSet(relations, orderedElements);
        assertEquals(1, set.size());
        assertTrue(set.contains("J(P1, P2)"));
        assertFalse(set.contains("J(P2, P1)"));

        Set<String> other = new LinkedHashSet<>(AnnotationRelationRules.normalizedExpressionSet(
                List.of(rel("s1", "J", element("e1"), element("e2"))), orderedElements));
        assertEquals(Set.of("J(P1, P2)"), other);
    }
}

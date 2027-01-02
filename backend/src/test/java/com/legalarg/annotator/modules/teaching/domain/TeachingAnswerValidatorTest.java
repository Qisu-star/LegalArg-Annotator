package com.legalarg.annotator.modules.teaching.domain;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.legalarg.annotator.common.annotation.AnnotationRuleException;
import com.legalarg.annotator.common.annotation.PrecutBoundaryDeriver;
import com.legalarg.annotator.modules.teaching.dto.TeachingElement;
import com.legalarg.annotator.modules.teaching.dto.TeachingRelation;
import com.legalarg.annotator.modules.teaching.dto.TeachingRelationOperand;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class TeachingAnswerValidatorTest {

    private static final String FULL_TEXT = "前文。裁判理由第一句。第二句；第三句。结语";
    private static final int START = FULL_TEXT.indexOf("裁判理由");
    private static final int END = FULL_TEXT.indexOf("结语");
    private static final List<Integer> BOUNDARIES =
            PrecutBoundaryDeriver.deriveForRange(FULL_TEXT, START, END);
    private static final List<String> GUIDE_TAGS = List.of(
            "非命题要素", "命题要素", "支持（S）", "反对（A）", "组合（J）", "匹配（M）", "同一（I）");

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

    @Test
    @DisplayName("014/015 合法要素区间对齐预切边界且位于裁判理由范围内即可通过")
    void acceptsValidElements() {
        assertDoesNotThrow(() -> TeachingAnswerValidator.validateElements(
                List.of(element("e1", START, BOUNDARIES.get(0), "GM", "GM-L"),
                        element("e2", BOUNDARIES.get(0), BOUNDARIES.get(1), "SM", "SM-C")),
                FULL_TEXT, START, END, BOUNDARIES, GUIDE_TAGS));
    }

    @Test
    @DisplayName("014/015 AC-04 缺 GM/SM 子类型、非法标签或错误子类型被拒绝")
    void rejectsInvalidTags() {
        AnnotationRuleException missing = assertThrows(AnnotationRuleException.class,
                () -> TeachingAnswerValidator.validateElements(
                        List.of(element("e1", START, BOUNDARIES.get(0), "GM", null)),
                        FULL_TEXT, START, END, BOUNDARIES, GUIDE_TAGS));
        assertTrue(missing.getMessage().contains("必须选择二级子类型"));
        AnnotationRuleException wrong = assertThrows(AnnotationRuleException.class,
                () -> TeachingAnswerValidator.validateElements(
                        List.of(element("e1", START, BOUNDARIES.get(0), "GM", "GM-C")),
                        FULL_TEXT, START, END, BOUNDARIES, GUIDE_TAGS));
        assertTrue(wrong.getMessage().contains("二级子类型不合法"));
        AnnotationRuleException unknown = assertThrows(AnnotationRuleException.class,
                () -> TeachingAnswerValidator.validateElements(
                        List.of(element("e1", START, BOUNDARIES.get(0), "XX", null)),
                        FULL_TEXT, START, END, BOUNDARIES, GUIDE_TAGS));
        assertTrue(unknown.getMessage().contains("一级标签不合法"));
        AnnotationRuleException unexpected = assertThrows(AnnotationRuleException.class,
                () -> TeachingAnswerValidator.validateElements(
                        List.of(element("e1", START, BOUNDARIES.get(0), "GF", "GM-L")),
                        FULL_TEXT, START, END, BOUNDARIES, GUIDE_TAGS));
        assertTrue(unexpected.getMessage().contains("不带二级子类型"));
    }

    @Test
    @DisplayName("014/015 标签必须属于作业所用指南声明的标签体系")
    void rejectsTagOutsideGuide() {
        AnnotationRuleException error = assertThrows(AnnotationRuleException.class,
                () -> TeachingAnswerValidator.validateElements(
                        List.of(element("e1", START, BOUNDARIES.get(0), "GM", "GM-L")),
                        FULL_TEXT, START, END, BOUNDARIES, List.of("非命题要素")));
        assertTrue(error.getMessage().contains("不在指南标签体系"));
    }

    @Test
    @DisplayName("014/015 AC-04 越界、未对齐预切边界、重叠与重复 key 被拒绝")
    void rejectsInvalidRanges() {
        AnnotationRuleException outside = assertThrows(AnnotationRuleException.class,
                () -> TeachingAnswerValidator.validateElements(
                        List.of(element("e1", START - 1, BOUNDARIES.get(0), "GM", "GM-L")),
                        FULL_TEXT, START, END, BOUNDARIES, GUIDE_TAGS));
        assertTrue(outside.getMessage().contains("超出裁判理由范围"));
        AnnotationRuleException misaligned = assertThrows(AnnotationRuleException.class,
                () -> TeachingAnswerValidator.validateElements(
                        List.of(element("e1", START + 1, BOUNDARIES.get(0), "GM", "GM-L")),
                        FULL_TEXT, START, END, BOUNDARIES, GUIDE_TAGS));
        assertTrue(misaligned.getMessage().contains("未对齐预切边界"));
        AnnotationRuleException overlap = assertThrows(AnnotationRuleException.class,
                () -> TeachingAnswerValidator.validateElements(
                        List.of(element("e1", START, BOUNDARIES.get(1), "GM", "GM-L"),
                                element("e2", BOUNDARIES.get(0), BOUNDARIES.get(1), "SM", "SM")),
                        FULL_TEXT, START, END, BOUNDARIES, GUIDE_TAGS));
        assertTrue(overlap.getMessage().contains("不能重叠"));
        AnnotationRuleException duplicate = assertThrows(AnnotationRuleException.class,
                () -> TeachingAnswerValidator.validateElements(
                        List.of(element("e1", START, BOUNDARIES.get(0), "GM", "GM-L"),
                                element("e1", BOUNDARIES.get(0), BOUNDARIES.get(1), "SM", "SM")),
                        FULL_TEXT, START, END, BOUNDARIES, GUIDE_TAGS));
        assertTrue(duplicate.getMessage().contains("标识重复"));
    }

    @Test
    @DisplayName("014/015 AC-03/AC-05 关系元数、重复操作数、引用完整性与指南关系类型被校验")
    void validatesRelations() {
        List<TeachingElement> elements = List.of(
                element("e1", START, BOUNDARIES.get(0), "GM", "GM-L"),
                element("e2", BOUNDARIES.get(0), BOUNDARIES.get(1), "SM", "SM"));
        assertDoesNotThrow(() -> TeachingAnswerValidator.validateRelations(
                List.of(relation("r1", "J", elementRef("e1"), elementRef("e2")),
                        relation("r2", "M", relationRef("r1"), elementRef("e2"))),
                elements, GUIDE_TAGS));

        AnnotationRuleException arity = assertThrows(AnnotationRuleException.class,
                () -> TeachingAnswerValidator.validateRelations(
                        List.of(relation("r1", "S", elementRef("e1"))), elements, GUIDE_TAGS));
        assertTrue(arity.getMessage().contains("恰好有 2 个操作数"));
        AnnotationRuleException duplicate = assertThrows(AnnotationRuleException.class,
                () -> TeachingAnswerValidator.validateRelations(
                        List.of(relation("r1", "J", elementRef("e1"), elementRef("e1"))),
                        elements, GUIDE_TAGS));
        assertTrue(duplicate.getMessage().contains("操作数重复"));
        AnnotationRuleException dangling = assertThrows(AnnotationRuleException.class,
                () -> TeachingAnswerValidator.validateRelations(
                        List.of(relation("r1", "S", elementRef("e1"), elementRef("missing"))),
                        elements, GUIDE_TAGS));
        assertTrue(dangling.getMessage().contains("集合外的要素"));
        AnnotationRuleException forward = assertThrows(AnnotationRuleException.class,
                () -> TeachingAnswerValidator.validateRelations(
                        List.of(relation("r1", "S", elementRef("e1"), relationRef("r2")),
                                relation("r2", "S", elementRef("e1"), elementRef("e2"))),
                        elements, GUIDE_TAGS));
        assertTrue(forward.getMessage().contains("此前已建立"));
        AnnotationRuleException guide = assertThrows(AnnotationRuleException.class,
                () -> TeachingAnswerValidator.validateRelations(
                        List.of(relation("r1", "J", elementRef("e1"), elementRef("e2"))),
                        elements, List.of("支持（S）")));
        assertTrue(guide.getMessage().contains("不在指南标签体系"));
    }
}

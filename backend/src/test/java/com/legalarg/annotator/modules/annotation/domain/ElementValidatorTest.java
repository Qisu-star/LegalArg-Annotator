package com.legalarg.annotator.modules.annotation.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.legalarg.annotator.common.annotation.AnnotationRuleException;
import com.legalarg.annotator.common.annotation.ElementAssignment;
import com.legalarg.annotator.common.annotation.StageElement;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class ElementValidatorTest {

    private static final List<StageElement> BASE = List.of(
            new StageElement("K1", 1, 0, 3, null, null),
            new StageElement("K2", 2, 3, 6, null, null));

    @Test
    @DisplayName("008 AC-05 提交的要素标签按统一切割顺序保存，草稿允许待分配与缺子类型")
    void validatesDraftAndSubmit() {
        List<ElementAssignment> draft = ElementValidator.validateDraft(
                List.of(new ElementAssignment("K2", "GM", null), new ElementAssignment("K1", null, null)),
                BASE, List.of());
        assertEquals("K1", draft.get(0).key());
        assertNull(draft.get(0).primaryTag());
        assertEquals("GM", draft.get(1).primaryTag());
        assertNull(draft.get(1).subType());

        List<ElementAssignment> submitted = ElementValidator.validateSubmit(
                List.of(new ElementAssignment("K2", "IS", null), new ElementAssignment("K1", "SM", "SM-C")),
                BASE, List.of());
        assertEquals("K1", submitted.get(0).key());
        assertEquals("SM-C", submitted.get(0).subType());
    }

    @Test
    @DisplayName("008 AC-03/AC-04 非法子类型与提交缺子类型返回规则错误")
    void rejectsInvalidSubTypes() {
        assertThrows(AnnotationRuleException.class, () -> ElementValidator.validateDraft(
                List.of(new ElementAssignment("K1", "GM", "SM-C"), new ElementAssignment("K2", "IS", null)),
                BASE, List.of()));
        assertThrows(AnnotationRuleException.class, () -> ElementValidator.validateSubmit(
                List.of(new ElementAssignment("K1", "GM", null), new ElementAssignment("K2", "IS", null)),
                BASE, List.of()));
        assertThrows(AnnotationRuleException.class, () -> ElementValidator.validateDraft(
                List.of(new ElementAssignment("K1", "IS", "GM-L"), new ElementAssignment("K2", null, null)),
                BASE, List.of()));
    }

    @Test
    @DisplayName("008 BR-02/AC-06 不可新增、删除或重复要素；请求必须覆盖全部 key")
    void rejectsMissingExtraAndDuplicateKeys() {
        assertThrows(AnnotationRuleException.class, () -> ElementValidator.validateDraft(
                List.of(new ElementAssignment("K1", null, null)), BASE, List.of()));
        assertThrows(AnnotationRuleException.class, () -> ElementValidator.validateDraft(
                List.of(new ElementAssignment("K1", null, null), new ElementAssignment("K2", null, null),
                        new ElementAssignment("K3", null, null)), BASE, List.of()));
        assertThrows(AnnotationRuleException.class, () -> ElementValidator.validateDraft(
                List.of(new ElementAssignment("K1", null, null), new ElementAssignment("K1", "IS", null)),
                BASE, List.of()));
    }

    @Test
    @DisplayName("008 BR-03 未知标签及指南不允许的一级标签返回 422 对应错误")
    void restrictsToGuideTags() {
        assertThrows(AnnotationRuleException.class, () -> ElementValidator.validateDraft(
                List.of(new ElementAssignment("K1", "UNKNOWN", null),
                        new ElementAssignment("K2", "IS", null)),
                BASE, List.of()));
        assertThrows(AnnotationRuleException.class, () -> ElementValidator.validateDraft(
                List.of(new ElementAssignment("K1", "GM", null),
                        new ElementAssignment("K2", "IS", null)),
                BASE, List.of("命题要素")));
    }
}

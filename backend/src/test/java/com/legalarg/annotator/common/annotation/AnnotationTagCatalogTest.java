package com.legalarg.annotator.common.annotation;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class AnnotationTagCatalogTest {

    @Test
    @DisplayName("014/015 标签目录包含指南 v1.2 的 10 类一级标签与 GM/SM 子类型")
    void exposesOfficialCatalog() {
        for (String tag : List.of("IS", "AS", "SS", "JG", "JD", "Non-O", "GM", "SM", "GF", "SF")) {
            assertTrue(AnnotationTagCatalog.isPrimaryTag(tag), tag);
        }
        assertFalse(AnnotationTagCatalog.isPrimaryTag("GM-C"));
        assertTrue(AnnotationTagCatalog.requiresSubType("GM"));
        assertTrue(AnnotationTagCatalog.requiresSubType("SM"));
        assertFalse(AnnotationTagCatalog.requiresSubType("GF"));
        assertTrue(AnnotationTagCatalog.isValidSubType("GM", "GM-L"));
        assertTrue(AnnotationTagCatalog.isValidSubType("SM", "SM-C"));
        assertFalse(AnnotationTagCatalog.isValidSubType("GM", "SM-C"));
        assertFalse(AnnotationTagCatalog.isValidSubType("SM", "GM-L"));
        assertFalse(AnnotationTagCatalog.isValidSubType("GF", "GM-L"));
        for (String kind : List.of("S", "A", "J", "M", "I")) {
            assertTrue(AnnotationTagCatalog.isRelationKind(kind), kind);
        }
        assertFalse(AnnotationTagCatalog.isRelationKind("X"));
    }

    @Test
    @DisplayName("014 指南只声明命题要素分组时仅允许命题标签")
    void restrictsTagsToDeclaredGuideGroups() {
        List<String> guideTags = List.of("命题要素");
        assertTrue(AnnotationTagCatalog.isTagAllowedByGuide("GM", guideTags));
        assertTrue(AnnotationTagCatalog.isTagAllowedByGuide("SF", guideTags));
        assertFalse(AnnotationTagCatalog.isTagAllowedByGuide("IS", guideTags));
        assertFalse(AnnotationTagCatalog.isRelationAllowedByGuide("S", guideTags));

        assertTrue(AnnotationTagCatalog.isTagAllowedByGuide("IS", List.of("非命题要素")));
        assertFalse(AnnotationTagCatalog.isTagAllowedByGuide("GM", List.of("非命题要素")));
        assertTrue(AnnotationTagCatalog.isTagAllowedByGuide("GM", List.of("GM")));
    }

    @Test
    @DisplayName("014 指南未声明可识别标签分组时回退到 v1.2 全量目录")
    void fallsBackToFullCatalogForUnstructuredGuideTags() {
        List<String> guideTags = List.of("课堂练习", "自定义标签");
        assertTrue(AnnotationTagCatalog.isTagAllowedByGuide("IS", guideTags));
        assertTrue(AnnotationTagCatalog.isTagAllowedByGuide("GM", guideTags));
        assertTrue(AnnotationTagCatalog.isRelationAllowedByGuide("S", guideTags));
    }

    @Test
    @DisplayName("014 指南声明的关系类型分组限制关系类型选择")
    void restrictsRelationKindsToDeclaredGuideGroups() {
        List<String> guideTags = List.of("支持（S）", "反对（A）");
        assertTrue(AnnotationTagCatalog.isRelationAllowedByGuide("S", guideTags));
        assertTrue(AnnotationTagCatalog.isRelationAllowedByGuide("A", guideTags));
        assertFalse(AnnotationTagCatalog.isRelationAllowedByGuide("J", guideTags));
        assertFalse(AnnotationTagCatalog.isTagAllowedByGuide("GM", guideTags));
    }
}

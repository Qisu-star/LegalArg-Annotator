package com.legalarg.annotator.modules.annotation.domain;

import com.legalarg.annotator.common.annotation.AnnotationRuleException;
import com.legalarg.annotator.common.annotation.AnnotationTagCatalog;
import com.legalarg.annotator.common.annotation.ElementAssignment;
import com.legalarg.annotator.common.annotation.StageElement;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 008 要素标签校验（纯领域规则）。
 *
 * <p>要素集合必须与统一切割快照 1:1 对应：不接受新增/删除/重复 key，也不接受标签以外的字段
 * （字段级拒绝由应用服务在反序列化时完成）。草稿允许待分配/缺子类型；提交要求每个要素完整合法。
 * 一级标签与二级子类型来自指南声明的标签体系，由 {@link AnnotationTagCatalog} 解释。</p>
 */
public final class ElementValidator {

    private ElementValidator() {
    }

    public static List<ElementAssignment> validateDraft(
            List<ElementAssignment> assignments,
            List<StageElement> baseElements,
            List<String> guideTags) {
        return validate(assignments, baseElements, guideTags, false);
    }

    public static List<ElementAssignment> validateSubmit(
            List<ElementAssignment> assignments,
            List<StageElement> baseElements,
            List<String> guideTags) {
        return validate(assignments, baseElements, guideTags, true);
    }

    private static List<ElementAssignment> validate(
            List<ElementAssignment> assignments,
            List<StageElement> baseElements,
            List<String> guideTags,
            boolean submit) {
        List<StageElement> base = baseElements == null ? List.of() : baseElements;
        List<ElementAssignment> values = assignments == null ? List.of() : assignments;
        Map<String, StageElement> baseByKey = new LinkedHashMap<>();
        Map<String, Integer> labelByKey = new HashMap<>();
        for (StageElement element : base) {
            baseByKey.put(element.key(), element);
            labelByKey.put(element.key(), element.seq());
        }
        Map<String, ElementAssignment> byKey = new LinkedHashMap<>();
        Set<String> duplicates = new HashSet<>();
        for (ElementAssignment value : values) {
            if (value == null) {
                throw new AnnotationRuleException("要素分配不能为空");
            }
            if (value.key() == null || value.key().isBlank()) {
                throw new AnnotationRuleException("要素 key 不能为空");
            }
            if (!baseByKey.containsKey(value.key())) {
                throw new AnnotationRuleException("不能新增或删除要素：未知要素 key " + value.key());
            }
            if (byKey.putIfAbsent(value.key(), value) != null) {
                throw new AnnotationRuleException("要素 key 重复：" + value.key());
            }
        }
        List<String> missing = new ArrayList<>();
        for (String key : baseByKey.keySet()) {
            if (!byKey.containsKey(key)) {
                missing.add(label(key, labelByKey));
            }
        }
        if (!missing.isEmpty()) {
            throw new AnnotationRuleException("要素集合必须与统一切割快照一一对应，缺少：" + String.join("、", missing));
        }
        List<ElementAssignment> ordered = new ArrayList<>();
        for (StageElement baseElement : base) {
            ElementAssignment value = byKey.get(baseElement.key());
            validateLabels(value, label(baseElement.key(), labelByKey), guideTags, submit);
            ordered.add(new ElementAssignment(baseElement.key(), blankToNull(value.primaryTag()), blankToNull(value.subType())));
        }
        return ordered;
    }

    private static void validateLabels(
            ElementAssignment value, String elementLabel, List<String> guideTags, boolean submit) {
        String primary = blankToNull(value.primaryTag());
        String subType = blankToNull(value.subType());
        if (primary == null) {
            if (subType != null) {
                throw new AnnotationRuleException(elementLabel + " 未选择一级标签时不能填写二级子类型");
            }
            if (submit) {
                throw new AnnotationRuleException(elementLabel + " 尚未选择一级标签");
            }
            return;
        }
        if (!AnnotationTagCatalog.isPrimaryTag(primary)) {
            throw new AnnotationRuleException(elementLabel + " 存在未知一级标签：" + primary);
        }
        if (!AnnotationTagCatalog.isTagAllowedByGuide(primary, guideTags)) {
            throw new AnnotationRuleException(elementLabel + " 的一级标签不在本任务指南允许范围内：" + primary);
        }
        if (AnnotationTagCatalog.requiresSubType(primary)) {
            if (subType == null) {
                if (submit) {
                    throw new AnnotationRuleException(elementLabel + " 的 " + primary + " 必须选择二级子类型");
                }
                return;
            }
            if (!AnnotationTagCatalog.isValidSubType(primary, subType)) {
                throw new AnnotationRuleException(
                        elementLabel + " 的二级子类型 " + subType + " 不适用于一级标签 " + primary);
            }
        } else if (subType != null) {
            throw new AnnotationRuleException(elementLabel + " 的一级标签 " + primary + " 不允许二级子类型");
        }
    }

    private static String label(String key, Map<String, Integer> labelByKey) {
        Integer index = labelByKey.get(key);
        return "P" + (index == null ? "?" : index) + "(" + key + ")";
    }

    private static String blankToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }
}

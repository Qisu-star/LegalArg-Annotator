package com.legalarg.annotator.modules.teaching.domain;

import com.legalarg.annotator.common.annotation.AnnotationRelation;
import com.legalarg.annotator.common.annotation.AnnotationRelationOperand;
import com.legalarg.annotator.common.annotation.AnnotationRelationRules;
import com.legalarg.annotator.common.annotation.AnnotationRuleException;
import com.legalarg.annotator.common.annotation.AnnotationTagCatalog;
import com.legalarg.annotator.modules.teaching.dto.TeachingElement;
import com.legalarg.annotator.modules.teaching.dto.TeachingRelation;
import com.legalarg.annotator.modules.teaching.dto.TeachingRelationOperand;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * 014/015 教学要素与关系作答校验：标签来自指南标签体系，区间在裁判理由范围内且对齐预切边界。
 */
public final class TeachingAnswerValidator {

    private static final int MAX_KEY_LENGTH = 128;

    private TeachingAnswerValidator() {
    }

    /**
     * 校验要素列表：合法标签/子类型、区间在裁判理由范围内且首尾为预切边界、要素互不重叠、key 唯一。
     *
     * @throws AnnotationRuleException 任一规则不满足
     */
    public static void validateElements(
            List<TeachingElement> elements,
            String fullText,
            int reasoningStart,
            int reasoningEnd,
            List<Integer> precutBoundaries,
            List<String> guideTags) {
        if (elements == null) {
            throw new AnnotationRuleException("要素列表不能为空");
        }
        Set<String> keys = new HashSet<>();
        Set<Integer> edges = new HashSet<>();
        edges.add(reasoningStart);
        edges.add(reasoningEnd);
        if (precutBoundaries != null) {
            edges.addAll(precutBoundaries);
        }
        List<int[]> ranges = new ArrayList<>();
        for (int index = 0; index < elements.size(); index++) {
            TeachingElement element = elements.get(index);
            int ordinal = index + 1;
            if (element == null) {
                throw new AnnotationRuleException("要素 P" + ordinal + " 不能为空");
            }
            String key = element.key();
            if (isBlank(key)) {
                throw new AnnotationRuleException("要素 P" + ordinal + " 的标识不能为空");
            }
            if (key.length() > MAX_KEY_LENGTH) {
                throw new AnnotationRuleException("要素 P" + ordinal + " 的标识过长");
            }
            if (!keys.add(key)) {
                throw new AnnotationRuleException("要素标识重复：" + key);
            }
            Integer startValue = element.start();
            Integer endValue = element.end();
            if (startValue == null || endValue == null) {
                throw new AnnotationRuleException("要素 P" + ordinal + " 缺少区间");
            }
            int start = startValue;
            int end = endValue;
            if (start < 0 || end <= start || end > fullText.length()) {
                throw new AnnotationRuleException("要素 P" + ordinal + " 的区间非法");
            }
            if (start < reasoningStart || end > reasoningEnd) {
                throw new AnnotationRuleException("要素 P" + ordinal + " 超出裁判理由范围");
            }
            if (!edges.contains(start) || !edges.contains(end)) {
                throw new AnnotationRuleException("要素 P" + ordinal + " 的区间未对齐预切边界");
            }
            String primaryTag = element.primaryTag();
            if (!AnnotationTagCatalog.isPrimaryTag(primaryTag)) {
                throw new AnnotationRuleException("要素 P" + ordinal + " 的一级标签不合法：" + primaryTag);
            }
            if (!AnnotationTagCatalog.isTagAllowedByGuide(primaryTag, guideTags)) {
                throw new AnnotationRuleException(
                        "要素 P" + ordinal + " 的标签不在指南标签体系中：" + primaryTag);
            }
            String subType = element.subType();
            if (AnnotationTagCatalog.requiresSubType(primaryTag)) {
                if (isBlank(subType)) {
                    throw new AnnotationRuleException(
                            "要素 P" + ordinal + " 的 " + primaryTag + " 必须选择二级子类型");
                }
                if (!AnnotationTagCatalog.isValidSubType(primaryTag, subType)) {
                    throw new AnnotationRuleException(
                            "要素 P" + ordinal + " 的二级子类型不合法：" + subType);
                }
            } else if (!isBlank(subType)) {
                throw new AnnotationRuleException(
                        "要素 P" + ordinal + " 的标签 " + primaryTag + " 不带二级子类型");
            }
            ranges.add(new int[] {start, end, ordinal});
        }
        ranges.sort(Comparator.comparingInt((int[] range) -> range[0]).thenComparingInt(range -> range[1]));
        for (int index = 1; index < ranges.size(); index++) {
            int[] previous = ranges.get(index - 1);
            int[] current = ranges.get(index);
            if (current[0] < previous[1]) {
                throw new AnnotationRuleException(
                        "要素区间不能重叠：P" + previous[2] + " 与 P" + current[2]);
            }
        }
    }

    /**
     * 校验关系列表（009 BR-02–BR-04）：操作数/元数/方向/去重/引用完整性与指南关系类型。
     *
     * @throws AnnotationRuleException 任一规则不满足
     */
    public static void validateRelations(
            List<TeachingRelation> relations,
            List<TeachingElement> elements,
            List<String> guideTags) {
        if (relations == null) {
            throw new AnnotationRuleException("关系列表不能为空");
        }
        List<String> elementKeys = new ArrayList<>();
        if (elements != null) {
            for (TeachingElement element : elements) {
                if (element != null) {
                    elementKeys.add(element.key());
                }
            }
        }
        List<AnnotationRelation> common = new ArrayList<>();
        for (TeachingRelation relation : relations) {
            if (relation == null) {
                throw new AnnotationRuleException("关系不能为空");
            }
            if (relation.key() != null && relation.key().length() > MAX_KEY_LENGTH) {
                throw new AnnotationRuleException("关系标识过长：" + relation.key());
            }
            List<AnnotationRelationOperand> operands = new ArrayList<>();
            if (relation.operands() != null) {
                for (TeachingRelationOperand operand : relation.operands()) {
                    if (operand == null) {
                        operands.add(null);
                    } else {
                        if (operand.key() != null && operand.key().length() > MAX_KEY_LENGTH) {
                            throw new AnnotationRuleException("关系操作数标识过长：" + operand.key());
                        }
                        operands.add(new AnnotationRelationOperand(operand.kind(), operand.key()));
                    }
                }
            }
            common.add(new AnnotationRelation(relation.key(), relation.kind(), operands));
        }
        AnnotationRelationRules.validate(common, elementKeys);
        for (TeachingRelation relation : relations) {
            if (!AnnotationTagCatalog.isRelationAllowedByGuide(relation.kind(), guideTags)) {
                throw new AnnotationRuleException(
                        "关系类型不在指南标签体系中：" + relation.kind());
            }
        }
    }

    public static List<String> elementKeys(List<TeachingElement> elements) {
        List<String> keys = new ArrayList<>();
        if (elements != null) {
            for (TeachingElement element : elements) {
                if (element != null && element.key() != null) {
                    keys.add(element.key());
                }
            }
        }
        return keys;
    }

    private static boolean isBlank(String value) {
        return value == null || value.trim().isEmpty();
    }
}

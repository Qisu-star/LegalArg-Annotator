package com.legalarg.annotator.modules.teaching.domain;

import com.legalarg.annotator.common.annotation.AnnotationRelation;
import com.legalarg.annotator.common.annotation.AnnotationRelationOperand;
import com.legalarg.annotator.common.annotation.AnnotationRelationRules;
import com.legalarg.annotator.modules.teaching.dto.TeachingAnswer;
import com.legalarg.annotator.modules.teaching.dto.TeachingElement;
import com.legalarg.annotator.modules.teaching.dto.TeachingRelation;
import com.legalarg.annotator.modules.teaching.dto.TeachingRelationOperand;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * 015 BR-07 教学判分：命题 交集/(参考答案要素数 + 学生多出要素数)；关系 规范化表达式集合 Jaccard。
 * 正确率保留 4 位小数，HALF_UP。
 */
public final class TeachingScorer {

    public static final int SCALE = 4;
    private static final BigDecimal ONE = new BigDecimal("1.0000");
    private static final BigDecimal ZERO = new BigDecimal("0.0000");

    private TeachingScorer() {
    }

    public static BigDecimal score(
            String type, TeachingAnswer reference, TeachingAnswer studentAnswer) {
        if ("element".equals(type)) {
            return scoreElement(reference, studentAnswer);
        }
        if ("relation".equals(type)) {
            return scoreRelation(reference, studentAnswer);
        }
        throw new IllegalArgumentException("作业类型非法");
    }

    /** 命题判分：区间、一级标签、二级标签三者完全一致计为交集；分母为参考要素数 + 学生多出要素数。 */
    public static BigDecimal scoreElement(TeachingAnswer reference, TeachingAnswer studentAnswer) {
        List<TeachingElement> referenceElements = elementsOf(reference);
        List<TeachingElement> studentElements = elementsOf(studentAnswer);
        if (referenceElements.isEmpty() && studentElements.isEmpty()) {
            return ONE;
        }
        if (referenceElements.isEmpty() || studentElements.isEmpty()) {
            return ZERO;
        }
        Set<String> referenceSignatures = new LinkedHashSet<>();
        for (TeachingElement element : referenceElements) {
            referenceSignatures.add(signature(element));
        }
        Set<String> studentSignatures = new LinkedHashSet<>();
        for (TeachingElement element : studentElements) {
            studentSignatures.add(signature(element));
        }
        int intersection = 0;
        for (TeachingElement element : referenceElements) {
            if (studentSignatures.contains(signature(element))) {
                intersection++;
            }
        }
        int extra = 0;
        for (TeachingElement element : studentElements) {
            if (!referenceSignatures.contains(signature(element))) {
                extra++;
            }
        }
        int denominator = referenceElements.size() + extra;
        if (denominator == 0) {
            return ONE;
        }
        return BigDecimal.valueOf(intersection)
                .divide(BigDecimal.valueOf(denominator), SCALE, RoundingMode.HALF_UP);
    }

    /** 关系判分：规范化表达式集合的 Jaccard；双空为 1.0，任一空集另一非空为 0.0。 */
    public static BigDecimal scoreRelation(TeachingAnswer reference, TeachingAnswer studentAnswer) {
        List<TeachingElement> referenceElements = elementsOf(reference);
        List<TeachingElement> studentElements = elementsOf(studentAnswer);
        Set<String> referenceExpressions = AnnotationRelationRules.normalizedExpressionSet(
                toCommonRelations(relationsOf(reference)),
                TeachingAnswerValidator.elementKeys(referenceElements));
        Set<String> studentExpressions = AnnotationRelationRules.normalizedExpressionSet(
                toCommonRelations(relationsOf(studentAnswer)),
                TeachingAnswerValidator.elementKeys(studentElements));
        if (referenceExpressions.isEmpty() && studentExpressions.isEmpty()) {
            return ONE;
        }
        if (referenceExpressions.isEmpty() || studentExpressions.isEmpty()) {
            return ZERO;
        }
        int intersection = 0;
        for (String expression : referenceExpressions) {
            if (studentExpressions.contains(expression)) {
                intersection++;
            }
        }
        int union = referenceExpressions.size() + studentExpressions.size() - intersection;
        return BigDecimal.valueOf(intersection)
                .divide(BigDecimal.valueOf(union), SCALE, RoundingMode.HALF_UP);
    }

    private static List<TeachingElement> elementsOf(TeachingAnswer answer) {
        if (answer == null || answer.elements() == null) {
            return List.of();
        }
        List<TeachingElement> result = new ArrayList<>();
        for (TeachingElement element : answer.elements()) {
            if (element != null) {
                result.add(element);
            }
        }
        return result;
    }

    private static List<TeachingRelation> relationsOf(TeachingAnswer answer) {
        if (answer == null || answer.relations() == null) {
            return List.of();
        }
        List<TeachingRelation> result = new ArrayList<>();
        for (TeachingRelation relation : answer.relations()) {
            if (relation != null) {
                result.add(relation);
            }
        }
        return result;
    }

    private static List<AnnotationRelation> toCommonRelations(List<TeachingRelation> relations) {
        List<AnnotationRelation> common = new ArrayList<>();
        for (TeachingRelation relation : relations) {
            List<AnnotationRelationOperand> operands = new ArrayList<>();
            if (relation.operands() != null) {
                for (TeachingRelationOperand operand : relation.operands()) {
                    if (operand != null) {
                        operands.add(new AnnotationRelationOperand(operand.kind(), operand.key()));
                    }
                }
            }
            common.add(new AnnotationRelation(relation.key(), relation.kind(), operands));
        }
        return common;
    }

    private static String signature(TeachingElement element) {
        return element.start() + "|" + element.end() + "|" + element.primaryTag() + "|"
                + (element.subType() == null ? "" : element.subType());
    }
}

package com.legalarg.annotator.common.annotation;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 关系结构校验、原序表达式与规范化表达式（009 BR-02–BR-04、015 BR-07）。
 *
 * <p>规范化口径：S/A/M 保留操作数顺序；J/I 的操作数按“最小要素序号”升序并递归规范化，
 * 最小要素序号相同时以规范化表达式文本稳定排序。要素序号按传入的要素顺序派生 P1、P2…。</p>
 */
public final class AnnotationRelationRules {

    private AnnotationRelationRules() {
    }

    /**
     * 校验关系列表；关系只能引用要素集合中的要素或列表中位于它之前的关系。
     *
     * @throws AnnotationRuleException 任一规则不满足
     */
    public static void validate(List<AnnotationRelation> relations, Collection<String> elementKeys) {
        List<AnnotationRelation> list = relations == null ? List.of() : relations;
        Set<String> elements = elementKeys == null ? Set.of() : new HashSet<>(elementKeys);
        Map<String, Integer> indexByKey = new HashMap<>();
        for (int index = 0; index < list.size(); index++) {
            AnnotationRelation relation = list.get(index);
            if (relation == null) {
                throw new AnnotationRuleException("关系不能为空");
            }
            if (isBlank(relation.key())) {
                throw new AnnotationRuleException("关系标识不能为空");
            }
            if (indexByKey.putIfAbsent(relation.key(), index) != null) {
                throw new AnnotationRuleException("关系标识重复：" + relation.key());
            }
        }
        for (int index = 0; index < list.size(); index++) {
            AnnotationRelation relation = list.get(index);
            String kind = relation.kind();
            if (!AnnotationTagCatalog.isRelationKind(kind)) {
                throw new AnnotationRuleException("未知关系类型：" + kind);
            }
            List<AnnotationRelationOperand> operands =
                    relation.operands() == null ? List.of() : relation.operands();
            int count = operands.size();
            if ("S".equals(kind) || "A".equals(kind) || "M".equals(kind)) {
                if (count != 2) {
                    throw new AnnotationRuleException(
                            "关系类型 " + kind + " 必须恰好有 2 个操作数，当前为 " + count + " 个");
                }
            } else if (count < 2) {
                throw new AnnotationRuleException(
                        "关系类型 " + kind + " 至少需要 2 个操作数，当前为 " + count + " 个");
            }
            Set<String> seenOperands = new HashSet<>();
            for (AnnotationRelationOperand operand : operands) {
                if (operand == null) {
                    throw new AnnotationRuleException("关系操作数不能为空");
                }
                if (isBlank(operand.key())) {
                    throw new AnnotationRuleException("关系操作数标识不能为空");
                }
                String operandKind = operand.kind();
                if (!"element".equals(operandKind) && !"relation".equals(operandKind)) {
                    throw new AnnotationRuleException("未知关系操作数类型：" + operandKind);
                }
                if (!seenOperands.add(operandKind + ":" + operand.key())) {
                    throw new AnnotationRuleException("关系操作数重复：" + operand.key());
                }
                if ("element".equals(operandKind)) {
                    if (!elements.contains(operand.key())) {
                        throw new AnnotationRuleException("关系引用了要素集合外的要素：" + operand.key());
                    }
                } else {
                    Integer targetIndex = indexByKey.get(operand.key());
                    if (targetIndex == null) {
                        throw new AnnotationRuleException("关系引用了不存在的关系：" + operand.key());
                    }
                    if (targetIndex >= index) {
                        throw new AnnotationRuleException(
                                "关系只能引用此前已建立的关系：" + operand.key());
                    }
                }
            }
        }
    }

    /**
     * 渲染全部关系的表达式（key → 表达式）。
     *
     * @param relations 关系列表（先校验通过）
     * @param elementKeysInOrder 要素按展示顺序的 key 列表，序号为 P1、P2…
     * @param normalized true 时 J/I 递归按最小要素序号规范化；false 时保留录入顺序
     */
    public static Map<String, String> expressions(
            List<AnnotationRelation> relations,
            List<String> elementKeysInOrder,
            boolean normalized) {
        List<AnnotationRelation> list = relations == null ? List.of() : relations;
        List<String> elementKeys = elementKeysInOrder == null ? List.of() : elementKeysInOrder;
        Map<String, Integer> elementOrdinal = new HashMap<>();
        for (int index = 0; index < elementKeys.size(); index++) {
            elementOrdinal.put(elementKeys.get(index), index + 1);
        }
        Map<String, AnnotationRelation> byKey = new LinkedHashMap<>();
        for (AnnotationRelation relation : list) {
            byKey.putIfAbsent(relation.key(), relation);
        }
        Renderer renderer = new Renderer(byKey, elementOrdinal, normalized);
        Map<String, String> result = new LinkedHashMap<>();
        for (AnnotationRelation relation : list) {
            result.put(relation.key(), renderer.render(relation.key()).expression());
        }
        return result;
    }

    /** 规范化表达式集合（判对/差异比对使用）；重复关系按集合去重。 */
    public static Set<String> normalizedExpressionSet(
            List<AnnotationRelation> relations, List<String> elementKeysInOrder) {
        return new LinkedHashSet<>(expressions(relations, elementKeysInOrder, true).values());
    }

    private static boolean isBlank(String value) {
        return value == null || value.trim().isEmpty();
    }

    private record Rendered(String expression, int minOrdinal) {
    }

    private static final class Renderer {

        private final Map<String, AnnotationRelation> relations;
        private final Map<String, Integer> elementOrdinal;
        private final boolean normalized;
        private final Map<String, Rendered> cache = new HashMap<>();
        private final Set<String> visiting = new HashSet<>();

        private Renderer(
                Map<String, AnnotationRelation> relations,
                Map<String, Integer> elementOrdinal,
                boolean normalized) {
            this.relations = relations;
            this.elementOrdinal = elementOrdinal;
            this.normalized = normalized;
        }

        private Rendered render(String key) {
            Rendered cached = cache.get(key);
            if (cached != null) {
                return cached;
            }
            if (!visiting.add(key)) {
                throw new AnnotationRuleException("关系存在循环引用：" + key);
            }
            AnnotationRelation relation = relations.get(key);
            if (relation == null) {
                throw new AnnotationRuleException("关系引用了不存在的关系：" + key);
            }
            List<Rendered> operands = new ArrayList<>();
            List<AnnotationRelationOperand> rawOperands =
                    relation.operands() == null ? List.of() : relation.operands();
            for (AnnotationRelationOperand operand : rawOperands) {
                if (operand == null) {
                    throw new AnnotationRuleException("关系操作数不能为空");
                }
                if ("element".equals(operand.kind())) {
                    Integer ordinal = elementOrdinal.get(operand.key());
                    if (ordinal == null) {
                        throw new AnnotationRuleException("关系引用了要素集合外的要素：" + operand.key());
                    }
                    operands.add(new Rendered("P" + ordinal, ordinal));
                } else if ("relation".equals(operand.kind())) {
                    Rendered nested = render(operand.key());
                    operands.add(nested);
                } else {
                    throw new AnnotationRuleException("未知关系操作数类型：" + operand.kind());
                }
            }
            if (normalized && ("J".equals(relation.kind()) || "I".equals(relation.kind()))) {
                operands.sort(Comparator.comparingInt(Rendered::minOrdinal)
                        .thenComparing(Rendered::expression));
            }
            int minOrdinal = operands.stream().mapToInt(Rendered::minOrdinal).min().orElse(0);
            String expression = relation.kind() + "("
                    + String.join(", ", operands.stream().map(Rendered::expression).toList()) + ")";
            Rendered rendered = new Rendered(expression, minOrdinal);
            visiting.remove(key);
            cache.put(key, rendered);
            return rendered;
        }
    }
}

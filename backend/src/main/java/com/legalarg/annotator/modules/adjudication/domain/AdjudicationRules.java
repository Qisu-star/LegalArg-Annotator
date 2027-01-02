package com.legalarg.annotator.modules.adjudication.domain;

import com.legalarg.annotator.common.annotation.AnnotationRelation;
import com.legalarg.annotator.common.annotation.AnnotationRelationRules;
import com.legalarg.annotator.common.annotation.ElementAssignment;
import com.legalarg.annotator.common.annotation.StageCuttingUnit;
import com.legalarg.annotator.common.annotation.StageElement;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationSubmissionView;
import com.legalarg.annotator.modules.adjudication.dto.ConsistencySummaryView;
import com.legalarg.annotator.modules.adjudication.dto.CuttingBoundaryDiffView;
import com.legalarg.annotator.modules.adjudication.dto.ElementDiffOptionView;
import com.legalarg.annotator.modules.adjudication.dto.ElementDiffView;
import com.legalarg.annotator.modules.adjudication.dto.PairwiseConsistencyView;
import com.legalarg.annotator.modules.adjudication.dto.RelationDiffView;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * 010 共享一致率/差异与默认基底规则（纯领域）。
 */
public final class AdjudicationRules {

    public static final String STAGE_CUTTING = "cutting";
    public static final String STAGE_ELEMENT = "element";
    public static final String STAGE_RELATION = "relation";
    private static final double CUTTING_THRESHOLD = 0.80;

    private AdjudicationRules() {
    }

    public static ConsistencySummaryView consistency(
            String stage,
            List<AdjudicationSubmissionView> submissions,
            List<StageElement> baseElements) {
        List<AdjudicationSubmissionView> list = submissions == null ? List.of() : submissions;
        List<PairwiseConsistencyView> pairwise = new ArrayList<>();
        for (int i = 0; i < list.size(); i++) {
            for (int j = i + 1; j < list.size(); j++) {
                double score = switch (stage) {
                    case STAGE_CUTTING -> cuttingPairScore(list.get(i).units(), list.get(j).units());
                    case STAGE_ELEMENT -> elementPairScore(
                            list.get(i).elements(), list.get(j).elements(), baseElements);
                    case STAGE_RELATION -> relationPairScore(
                            list.get(i).relations(), list.get(j).relations(), elementKeys(baseElements));
                    default -> throw new IllegalArgumentException("未知裁定阶段：" + stage);
                };
                pairwise.add(new PairwiseConsistencyView(
                        list.get(i).versionId(), list.get(j).versionId(), score));
            }
        }
        Double minimum = pairwise.isEmpty()
                ? null : pairwise.stream().mapToDouble(PairwiseConsistencyView::score).min().orElse(0);
        Double average = pairwise.isEmpty()
                ? null : pairwise.stream().mapToDouble(PairwiseConsistencyView::score).average().orElse(0);
        Boolean cuttingThresholdMet = STAGE_CUTTING.equals(stage) && minimum != null
                ? minimum > CUTTING_THRESHOLD : null;
        return new ConsistencySummaryView(list.size(), pairwise, minimum, average, cuttingThresholdMet);
    }

    public static double cuttingPairScore(
            List<StageCuttingUnit> left, List<StageCuttingUnit> right) {
        Set<Integer> leftSet = boundaries(left);
        Set<Integer> rightSet = boundaries(right);
        Set<Integer> union = new HashSet<>(leftSet);
        union.addAll(rightSet);
        if (union.isEmpty()) {
            return 1.0;
        }
        Set<Integer> inter = new HashSet<>(leftSet);
        inter.retainAll(rightSet);
        return 2.0 * inter.size() / (leftSet.size() + rightSet.size());
    }

    public static double elementPairScore(
            List<ElementAssignment> left,
            List<ElementAssignment> right,
            List<StageElement> baseElements) {
        List<ElementAssignment> leftList = left == null ? List.of() : left;
        List<ElementAssignment> rightList = right == null ? List.of() : right;
        Map<String, String> leftMap = elementLabels(leftList);
        Map<String, String> rightMap = elementLabels(rightList);
        Set<String> keys;
        if (baseElements != null && !baseElements.isEmpty()) {
            keys = new LinkedHashSet<>();
            baseElements.forEach(element -> keys.add(element.key()));
        } else {
            keys = new HashSet<>(leftMap.keySet());
            keys.addAll(rightMap.keySet());
        }
        if (keys.isEmpty()) {
            return 1.0;
        }
        int matched = 0;
        for (String key : keys) {
            if (leftMap.containsKey(key) && rightMap.containsKey(key)
                    && leftMap.get(key).equals(rightMap.get(key))) {
                matched++;
            }
        }
        return (double) matched / keys.size();
    }

    public static double relationPairScore(
            List<AnnotationRelation> left,
            List<AnnotationRelation> right,
            List<String> elementOrder) {
        Set<String> leftSet = normalized(left, elementOrder);
        Set<String> rightSet = normalized(right, elementOrder);
        if (leftSet.isEmpty() && rightSet.isEmpty()) {
            return 1.0;
        }
        Set<String> union = new HashSet<>(leftSet);
        union.addAll(rightSet);
        Set<String> inter = new HashSet<>(leftSet);
        inter.retainAll(rightSet);
        return (double) inter.size() / union.size();
    }

    public static List<CuttingBoundaryDiffView> cuttingDiffItems(
            List<AdjudicationSubmissionView> submissions) {
        List<AdjudicationSubmissionView> list = submissions == null ? List.of() : submissions;
        if (list.size() < 2) {
            return List.of();
        }
        Map<String, Set<Integer>> boundaryByVersion = new LinkedHashMap<>();
        Set<Integer> union = new TreeSet<>();
        for (AdjudicationSubmissionView submission : list) {
            Set<Integer> boundaries = boundaries(submission.units());
            boundaryByVersion.put(submission.versionId(), boundaries);
            union.addAll(boundaries);
        }
        List<CuttingBoundaryDiffView> diffs = new ArrayList<>();
        for (Integer position : union) {
            List<String> with = new ArrayList<>();
            List<String> without = new ArrayList<>();
            for (AdjudicationSubmissionView submission : list) {
                if (boundaryByVersion.get(submission.versionId()).contains(position)) {
                    with.add(submission.versionId());
                } else {
                    without.add(submission.versionId());
                }
            }
            if (!with.isEmpty() && !without.isEmpty()) {
                diffs.add(new CuttingBoundaryDiffView(
                        "boundary:" + position, position, with, without));
            }
        }
        return diffs;
    }

    public static List<ElementDiffView> elementDiffItems(
            List<AdjudicationSubmissionView> submissions,
            List<StageElement> baseElements) {
        List<AdjudicationSubmissionView> list = submissions == null ? List.of() : submissions;
        if (list.size() < 2 || baseElements == null) {
            return List.of();
        }
        List<ElementDiffView> diffs = new ArrayList<>();
        for (StageElement baseElement : baseElements.stream()
                .sorted(Comparator.comparingInt(StageElement::seq)).toList()) {
            Map<String, ElementDiffOptionView> options = new LinkedHashMap<>();
            for (AdjudicationSubmissionView submission : list) {
                ElementAssignment value = findAssignment(submission.elements(), baseElement.key());
                String primary = value == null ? null : value.primaryTag();
                String subType = value == null ? null : value.subType();
                String optionKey = String.valueOf(primary) + "|" + String.valueOf(subType);
                ElementDiffOptionView existing = options.get(optionKey);
                if (existing == null) {
                    options.put(optionKey, new ElementDiffOptionView(primary, subType,
                            new ArrayList<>(List.of(submission.versionId()))));
                } else {
                    List<String> ids = new ArrayList<>(existing.versionIds());
                    ids.add(submission.versionId());
                    options.put(optionKey, new ElementDiffOptionView(primary, subType, ids));
                }
            }
            if (options.size() > 1) {
                List<ElementDiffOptionView> optionValues = new ArrayList<>(options.values());
                optionValues.sort(Comparator.comparing(
                        option -> String.valueOf(option.primaryTag()) + "|" + String.valueOf(option.subType())));
                diffs.add(new ElementDiffView(
                        "element:" + baseElement.key(), baseElement.key(), baseElement.seq(), optionValues));
            }
        }
        return diffs;
    }

    public static List<RelationDiffView> relationDiffItems(
            List<AdjudicationSubmissionView> submissions,
            List<StageElement> baseElements) {
        List<AdjudicationSubmissionView> list = submissions == null ? List.of() : submissions;
        if (list.size() < 2) {
            return List.of();
        }
        List<String> elementOrder = elementKeys(baseElements);
        Map<String, Set<String>> expressionsByVersion = new LinkedHashMap<>();
        Set<String> union = new TreeSet<>();
        for (AdjudicationSubmissionView submission : list) {
            Set<String> expressions = normalized(submission.relations(), elementOrder);
            expressionsByVersion.put(submission.versionId(), expressions);
            union.addAll(expressions);
        }
        List<RelationDiffView> diffs = new ArrayList<>();
        for (String expression : union) {
            List<String> versions = new ArrayList<>();
            for (AdjudicationSubmissionView submission : list) {
                if (expressionsByVersion.get(submission.versionId()).contains(expression)) {
                    versions.add(submission.versionId());
                }
            }
            if (!versions.isEmpty() && versions.size() < list.size()) {
                diffs.add(new RelationDiffView(
                        "relation:" + (diffs.size() + 1), expression, versions));
            }
        }
        return diffs;
    }

    /**
     * 默认基底：切割取与其他提交平均 F1 最高者（平局取最近提交）；要素/关系取最近提交。
     * 只有一份提交时取该版本。
     */
    public static String defaultBaseVersionId(
            String stage,
            List<AdjudicationSubmissionView> submissions,
            ConsistencySummaryView consistency) {
        List<AdjudicationSubmissionView> list = submissions == null ? List.of() : submissions;
        if (list.isEmpty()) {
            return null;
        }
        if (!STAGE_CUTTING.equals(stage) || list.size() == 1) {
            return latest(list);
        }
        Map<String, Double> averageByVersion = new LinkedHashMap<>();
        for (AdjudicationSubmissionView submission : list) {
            averageByVersion.put(submission.versionId(), 0.0);
        }
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (String id : averageByVersion.keySet()) {
            counts.put(id, 0);
        }
        if (consistency != null && consistency.pairwise() != null) {
            for (PairwiseConsistencyView pair : consistency.pairwise()) {
                averageByVersion.merge(pair.leftVersionId(), pair.score(), Double::sum);
                averageByVersion.merge(pair.rightVersionId(), pair.score(), Double::sum);
                counts.merge(pair.leftVersionId(), 1, Integer::sum);
                counts.merge(pair.rightVersionId(), 1, Integer::sum);
            }
        }
        String best = null;
        AdjudicationSubmissionView bestSubmission = null;
        double bestAverage = -1;
        for (AdjudicationSubmissionView submission : list) {
            int count = counts.get(submission.versionId());
            double average = count == 0 ? 0 : averageByVersion.get(submission.versionId()) / count;
            if (average > bestAverage
                    || (average == bestAverage && isLater(submission, bestSubmission))) {
                best = submission.versionId();
                bestSubmission = submission;
                bestAverage = average;
            }
        }
        return best;
    }

    private static boolean isLater(
            AdjudicationSubmissionView candidate, AdjudicationSubmissionView currentBest) {
        if (currentBest == null) {
            return true;
        }
        int byTime = candidate.submittedAt().compareTo(currentBest.submittedAt());
        if (byTime != 0) {
            return byTime > 0;
        }
        // DATETIME 精度只到秒时可能时间相同；ULID 版本标识按时间递增，作为确定的最近提交依据。
        return candidate.versionId().compareTo(currentBest.versionId()) > 0;
    }

    private static String latest(List<AdjudicationSubmissionView> list) {
        return list.stream()
                .max(Comparator.comparing(AdjudicationSubmissionView::submittedAt)
                        .thenComparing(AdjudicationSubmissionView::versionId))
                .map(AdjudicationSubmissionView::versionId)
                .orElse(null);
    }

    private static Set<Integer> boundaries(List<StageCuttingUnit> units) {
        Set<Integer> result = new TreeSet<>();
        if (units != null) {
            for (StageCuttingUnit unit : units) {
                result.add(unit.start());
                result.add(unit.end());
            }
        }
        return result;
    }

    private static Map<String, String> elementLabels(List<ElementAssignment> assignments) {
        Map<String, String> result = new LinkedHashMap<>();
        for (ElementAssignment assignment : assignments) {
            result.put(assignment.key(),
                    String.valueOf(assignment.primaryTag()) + "|" + String.valueOf(assignment.subType()));
        }
        return result;
    }

    private static ElementAssignment findAssignment(List<ElementAssignment> assignments, String key) {
        if (assignments == null) {
            return null;
        }
        for (ElementAssignment assignment : assignments) {
            if (key.equals(assignment.key())) {
                return assignment;
            }
        }
        return null;
    }

    private static Set<String> normalized(List<AnnotationRelation> relations, List<String> elementOrder) {
        if (relations == null) {
            return Set.of();
        }
        return AnnotationRelationRules.normalizedExpressionSet(relations, elementOrder);
    }

    private static List<String> elementKeys(List<StageElement> baseElements) {
        if (baseElements == null) {
            return List.of();
        }
        return baseElements.stream().sorted(Comparator.comparingInt(StageElement::seq))
                .map(StageElement::key).toList();
    }
}

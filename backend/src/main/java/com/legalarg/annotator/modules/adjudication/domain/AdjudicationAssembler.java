package com.legalarg.annotator.modules.adjudication.domain;

import com.github.f4b6a3.ulid.UlidCreator;
import com.legalarg.annotator.common.annotation.AnnotationRelation;
import com.legalarg.annotator.common.annotation.AnnotationRelationRules;
import com.legalarg.annotator.common.annotation.ElementAssignment;
import com.legalarg.annotator.common.annotation.StageCuttingUnit;
import com.legalarg.annotator.common.annotation.StageElement;
import com.legalarg.annotator.common.annotation.StageSnapshot;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationCuttingUnit;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationResultView;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationSubmissionView;
import com.legalarg.annotator.modules.adjudication.dto.SourceMappingView;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 010 拼装/快照/来源映射的纯领域逻辑。
 *
 * <p>前端提交当前阶段的 complete/partial result；本类按阶段把 result 与上一阶段确认快照
 * 合并成统一快照，并对比基底与各提交内容推导每个当前阶段对象的来源。来源类型：
 * inherited（与基底一致优先）、version（与其他提交对象一致）、adjudicator（手工编辑）。
 * 调用方负责 final 阶段校验与权限/状态事务。</p>
 */
public final class AdjudicationAssembler {

    public static final String SOURCE_INHERITED = "inherited";
    public static final String SOURCE_VERSION = "version";
    public static final String SOURCE_ADJUDICATOR = "adjudicator";

    private AdjudicationAssembler() {
    }

    public static AdjudicationResultView resultFromSubmission(
            String stage, AdjudicationSubmissionView submission) {
        if (submission == null) {
            return null;
        }
        return switch (stage) {
            case AdjudicationRules.STAGE_CUTTING -> new AdjudicationResultView(
                    submission.units() == null ? List.of() : submission.units().stream()
                            .map(unit -> new AdjudicationCuttingUnit(unit.start(), unit.end()))
                            .toList(),
                    null, null, null);
            case AdjudicationRules.STAGE_ELEMENT -> new AdjudicationResultView(
                    null, submission.elements() == null ? List.of() : submission.elements(), null, null);
            case AdjudicationRules.STAGE_RELATION -> new AdjudicationResultView(
                    null, null,
                    submission.relations() == null ? List.of() : submission.relations(),
                    submission.layout());
            default -> throw new IllegalArgumentException("未知裁定阶段：" + stage);
        };
    }

    public static AssemblyResult assemble(
            String stage,
            AdjudicationResultView result,
            StageSnapshot prior,
            List<AdjudicationSubmissionView> submissions,
            String baseVersionId) {
        return switch (stage) {
            case AdjudicationRules.STAGE_CUTTING ->
                    assembleCutting(result, submissions, baseVersionId);
            case AdjudicationRules.STAGE_ELEMENT ->
                    assembleElement(result, prior, submissions, baseVersionId);
            case AdjudicationRules.STAGE_RELATION ->
                    assembleRelation(result, prior, submissions, baseVersionId);
            default -> throw new IllegalArgumentException("未知裁定阶段：" + stage);
        };
    }

    private static AssemblyResult assembleCutting(
            AdjudicationResultView result,
            List<AdjudicationSubmissionView> submissions,
            String baseVersionId) {
        List<StageCuttingUnit> finalUnits = new ArrayList<>();
        List<SourceMappingView> mappings = new ArrayList<>();
        Set<String> adopted = new LinkedHashSet<>();
        if (baseVersionId != null) {
            adopted.add(baseVersionId);
        }
        List<AdjudicationCuttingUnit> units = result == null || result.units() == null
                ? List.of() : result.units();
        int seq = 1;
        for (AdjudicationCuttingUnit unit : units) {
            String range = unit.start() + ":" + unit.end();
            AdjudicationSubmissionView base = find(submissions, baseVersionId);
            StageCuttingUnit baseUnit = unitAtRange(base, unit.start(), unit.end());
            String sourceType;
            String sourceVersionId;
            String key;
            if (baseUnit != null) {
                sourceType = SOURCE_INHERITED;
                sourceVersionId = baseVersionId;
                key = baseUnit.key();
            } else {
                AdjudicationSubmissionView other = null;
                StageCuttingUnit otherUnit = null;
                for (AdjudicationSubmissionView submission : submissions) {
                    if (baseVersionId != null && baseVersionId.equals(submission.versionId())) {
                        continue;
                    }
                    StageCuttingUnit matched = unitAtRange(submission, unit.start(), unit.end());
                    if (matched != null) {
                        other = submission;
                        otherUnit = matched;
                        break;
                    }
                }
                if (other != null && otherUnit != null) {
                    sourceType = SOURCE_VERSION;
                    sourceVersionId = other.versionId();
                    key = otherUnit.key();
                    adopted.add(sourceVersionId);
                } else {
                    sourceType = SOURCE_ADJUDICATOR;
                    sourceVersionId = null;
                    key = newId();
                }
            }
            finalUnits.add(new StageCuttingUnit(key, seq++, unit.start(), unit.end()));
            mappings.add(new SourceMappingView("unit:" + key, sourceType, sourceVersionId));
        }
        return new AssemblyResult(
                new StageSnapshot(AdjudicationRules.STAGE_CUTTING, finalUnits, List.of(), List.of(), null),
                mappings,
                adopted);
    }

    private static AssemblyResult assembleElement(
            AdjudicationResultView result,
            StageSnapshot prior,
            List<AdjudicationSubmissionView> submissions,
            String baseVersionId) {
        if (prior == null) {
            throw new IllegalStateException("要素裁定缺少已确认统一切割快照");
        }
        List<ElementAssignment> requested = result == null || result.elements() == null
                ? List.of() : result.elements();
        Map<String, ElementAssignment> requestedByKey = new HashMap<>();
        for (ElementAssignment assignment : requested) {
            requestedByKey.put(assignment.key(), assignment);
        }
        List<StageElement> baseElements = baseElementsFromCutting(prior.cuttingUnits());
        List<StageElement> finalElements = new ArrayList<>();
        List<SourceMappingView> mappings = new ArrayList<>();
        Set<String> adopted = new LinkedHashSet<>();
        if (baseVersionId != null) {
            adopted.add(baseVersionId);
        }
        for (StageElement baseElement : baseElements) {
            ElementAssignment value = requestedByKey.get(baseElement.key());
            String primary = value == null ? null : value.primaryTag();
            String subType = value == null ? null : value.subType();
            ElementAssignment baseAssignment = assignmentIn(find(submissions, baseVersionId), baseElement.key());
            String sourceType;
            String sourceVersionId;
            if (sameLabels(baseAssignment, primary, subType)) {
                sourceType = SOURCE_INHERITED;
                sourceVersionId = baseVersionId;
            } else {
                AdjudicationSubmissionView other = null;
                for (AdjudicationSubmissionView submission : submissions) {
                    if (baseVersionId != null && baseVersionId.equals(submission.versionId())) {
                        continue;
                    }
                    if (sameLabels(assignmentIn(submission, baseElement.key()), primary, subType)) {
                        other = submission;
                        break;
                    }
                }
                if (other != null) {
                    sourceType = SOURCE_VERSION;
                    sourceVersionId = other.versionId();
                    adopted.add(sourceVersionId);
                } else {
                    sourceType = SOURCE_ADJUDICATOR;
                    sourceVersionId = null;
                }
            }
            finalElements.add(new StageElement(
                    baseElement.key(), baseElement.seq(), baseElement.start(), baseElement.end(),
                    primary, subType));
            mappings.add(new SourceMappingView(
                    "element:" + baseElement.key(), sourceType, sourceVersionId));
        }
        return new AssemblyResult(
                new StageSnapshot(AdjudicationRules.STAGE_ELEMENT,
                        prior.cuttingUnits(), finalElements, List.of(), null),
                mappings,
                adopted);
    }

    private static AssemblyResult assembleRelation(
            AdjudicationResultView result,
            StageSnapshot prior,
            List<AdjudicationSubmissionView> submissions,
            String baseVersionId) {
        if (prior == null) {
            throw new IllegalStateException("关系裁定缺少已确认统一要素快照");
        }
        List<AnnotationRelation> relations = result == null || result.relations() == null
                ? List.of() : result.relations();
        JsonNode layout = result == null ? null : result.layout();
        List<String> elementOrder = prior.elements().stream()
                .sorted(Comparator.comparingInt(StageElement::seq))
                .map(StageElement::key).toList();
        Map<String, String> finalExpressions = AnnotationRelationRules.expressions(
                relations, elementOrder, true);
        AdjudicationSubmissionView base = find(submissions, baseVersionId);
        Set<String> baseExpressions = base == null ? Set.of() : AnnotationRelationRules.normalizedExpressionSet(
                base.relations(), elementOrder);
        Set<String> adopted = new LinkedHashSet<>();
        if (baseVersionId != null) {
            adopted.add(baseVersionId);
        }
        List<SourceMappingView> mappings = new ArrayList<>();
        for (AnnotationRelation relation : relations) {
            String expression = finalExpressions.get(relation.key());
            String sourceType;
            String sourceVersionId;
            if (baseExpressions.contains(expression)) {
                sourceType = SOURCE_INHERITED;
                sourceVersionId = baseVersionId;
            } else {
                AdjudicationSubmissionView other = null;
                for (AdjudicationSubmissionView submission : submissions) {
                    if (baseVersionId != null && baseVersionId.equals(submission.versionId())) {
                        continue;
                    }
                    Set<String> expressions = AnnotationRelationRules.normalizedExpressionSet(
                            submission.relations(), elementOrder);
                    if (expressions.contains(expression)) {
                        other = submission;
                        break;
                    }
                }
                if (other != null) {
                    sourceType = SOURCE_VERSION;
                    sourceVersionId = other.versionId();
                    adopted.add(sourceVersionId);
                } else {
                    sourceType = SOURCE_ADJUDICATOR;
                    sourceVersionId = null;
                }
            }
            mappings.add(new SourceMappingView(
                    "relation:" + relation.key(), sourceType, sourceVersionId));
        }
        return new AssemblyResult(
                new StageSnapshot(AdjudicationRules.STAGE_RELATION,
                        prior.cuttingUnits(), prior.elements(), relations, layout),
                mappings,
                adopted);
    }

    private static List<StageElement> baseElementsFromCutting(List<StageCuttingUnit> units) {
        List<StageElement> result = new ArrayList<>();
        for (StageCuttingUnit unit : units.stream()
                .sorted(Comparator.comparingInt(StageCuttingUnit::seq)).toList()) {
            result.add(new StageElement(unit.key(), unit.seq(), unit.start(), unit.end(), null, null));
        }
        return result;
    }

    private static AdjudicationSubmissionView find(
            List<AdjudicationSubmissionView> submissions, String versionId) {
        if (versionId == null || submissions == null) {
            return null;
        }
        return submissions.stream().filter(submission -> versionId.equals(submission.versionId()))
                .findFirst().orElse(null);
    }

    private static StageCuttingUnit unitAtRange(
            AdjudicationSubmissionView submission, int start, int end) {
        if (submission == null || submission.units() == null) {
            return null;
        }
        for (StageCuttingUnit unit : submission.units()) {
            if (unit.start() == start && unit.end() == end) {
                return unit;
            }
        }
        return null;
    }

    private static ElementAssignment assignmentIn(
            AdjudicationSubmissionView submission, String key) {
        if (submission == null || submission.elements() == null) {
            return null;
        }
        for (ElementAssignment assignment : submission.elements()) {
            if (key.equals(assignment.key())) {
                return assignment;
            }
        }
        return null;
    }

    private static boolean sameLabels(
            ElementAssignment assignment, String primaryTag, String subType) {
        return assignment != null
                && java.util.Objects.equals(assignment.primaryTag(), primaryTag)
                && java.util.Objects.equals(assignment.subType(), subType);
    }

    private static String newId() {
        return UlidCreator.getUlid().toString().toUpperCase();
    }

    public record AssemblyResult(
            StageSnapshot snapshot,
            List<SourceMappingView> currentStageMappings,
            Set<String> adoptedVersionIds) {
    }
}

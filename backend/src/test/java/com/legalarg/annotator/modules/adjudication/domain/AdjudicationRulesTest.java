package com.legalarg.annotator.modules.adjudication.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.legalarg.annotator.common.annotation.AnnotationRelation;
import com.legalarg.annotator.common.annotation.AnnotationRelationOperand;
import com.legalarg.annotator.common.annotation.ElementAssignment;
import com.legalarg.annotator.common.annotation.StageCuttingUnit;
import com.legalarg.annotator.common.annotation.StageElement;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationSubmissionView;
import com.legalarg.annotator.modules.adjudication.dto.ConsistencySummaryView;
import com.legalarg.annotator.modules.adjudication.dto.PairwiseConsistencyView;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class AdjudicationRulesTest {

    @Test
    @DisplayName("010 AC-08 切割边界 F1 恰好 0.80 不达标，>0.80 达标")
    void cuttingThresholdIsStrict() {
        AdjudicationSubmissionView half = cutting("V1", "2027-01-01T10:00:00", 0, 1, 2, 3, 10);
        AdjudicationSubmissionView otherHalf = cutting("V2", "2027-01-01T11:00:00", 0, 1, 2, 4, 10);
        ConsistencySummaryView atThreshold = AdjudicationRules.consistency(
                AdjudicationRules.STAGE_CUTTING, List.of(half, otherHalf), List.of());
        assertEquals(0.8, atThreshold.minimum(), 0.000001);
        assertEquals(0.8, atThreshold.average(), 0.000001);
        assertFalse(atThreshold.cuttingThresholdMet());

        AdjudicationSubmissionView highA = cutting("V3", "2027-01-01T10:00:00", 0, 1, 2, 3, 4, 5, 10);
        AdjudicationSubmissionView highB = cutting("V4", "2027-01-01T11:00:00", 0, 1, 2, 3, 4, 6, 10);
        ConsistencySummaryView above = AdjudicationRules.consistency(
                AdjudicationRules.STAGE_CUTTING, List.of(highA, highB), List.of());
        assertTrue(above.minimum() > 0.80);
        assertTrue(above.cuttingThresholdMet());
        assertEquals(12.0 / 14.0, above.average(), 0.000001);
    }

    @Test
    @DisplayName("010 AC-02/AC-04 单份提交不做两两比较且可被采纳")
    void singleSubmissionHasNoThreshold() {
        AdjudicationSubmissionView only = cutting("V1", "2027-01-01T10:00:00", 0, 2, 10);
        ConsistencySummaryView summary = AdjudicationRules.consistency(
                AdjudicationRules.STAGE_CUTTING, List.of(only), List.of());
        assertEquals(1, summary.submissionCount());
        assertTrue(summary.pairwise().isEmpty());
        assertNull(summary.minimum());
        assertNull(summary.average());
        assertNull(summary.cuttingThresholdMet());
        assertEquals("V1",
                AdjudicationRules.defaultBaseVersionId(AdjudicationRules.STAGE_CUTTING,
                        List.of(only), summary));
    }

    @Test
    @DisplayName("010 AC-02 要素/关系阶段输出平均值、差异项且无 80% 门槛")
    void elementAndRelationConsistency() {
        List<StageElement> base = List.of(
                new StageElement("K1", 1, 0, 2, null, null),
                new StageElement("K2", 2, 2, 4, null, null));
        AdjudicationSubmissionView e1 = element("E1", "2027-01-01T10:00:00",
                new ElementAssignment("K1", "GM", "GM-L"),
                new ElementAssignment("K2", "IS", null));
        AdjudicationSubmissionView e2 = element("E2", "2027-01-01T11:00:00",
                new ElementAssignment("K1", "GM", "GM-I"),
                new ElementAssignment("K2", "IS", null));
        ConsistencySummaryView elementSummary = AdjudicationRules.consistency(
                AdjudicationRules.STAGE_ELEMENT, List.of(e1, e2), base);
        assertEquals(0.5, elementSummary.average(), 0.000001);
        assertNull(elementSummary.cuttingThresholdMet());
        assertEquals("element:K1",
                AdjudicationRules.elementDiffItems(List.of(e1, e2), base).get(0).id());
        assertEquals(2, AdjudicationRules.elementDiffItems(List.of(e1, e2), base)
                .get(0).options().size());

        List<StageElement> relationBase = List.of(
                new StageElement("K1", 1, 0, 1, "IS", null),
                new StageElement("K2", 2, 1, 2, "IS", null),
                new StageElement("K3", 3, 2, 3, "IS", null));
        AdjudicationSubmissionView r1 = relation("R1", "2027-01-01T10:00:00",
                relation("r1", "S", operand("element", "K1"), operand("element", "K2")), null);
        AdjudicationSubmissionView r2 = relation("R2", "2027-01-01T11:00:00",
                relation("r2", "S", operand("element", "K1"), operand("element", "K3")), null);
        ConsistencySummaryView relationSummary = AdjudicationRules.consistency(
                AdjudicationRules.STAGE_RELATION, List.of(r1, r2), relationBase);
        assertEquals(0.0, relationSummary.average(), 0.000001);
        assertNull(relationSummary.cuttingThresholdMet());
        assertEquals(2, AdjudicationRules.relationDiffItems(List.of(r1, r2), relationBase).size());
        assertTrue(AdjudicationRules.relationDiffItems(List.of(r1, r2), relationBase).stream()
                .allMatch(diff -> diff.id().startsWith("relation:")));
        assertEquals("S(P1, P2)", AdjudicationRules.relationDiffItems(
                List.of(r1, r2), relationBase).get(0).normalizedExpression());
    }

    @Test
    @DisplayName("010 BR-03 默认基底：切割平均 F1 最高优先，要素/关系取最近提交")
    void choosesDefaultBase() {
        List<AdjudicationSubmissionView> cuttingSubmissions = List.of(
                cutting("V1", "2027-01-01T10:00:00", 0, 2, 10),
                cutting("V2", "2027-01-02T10:00:00", 0, 3, 10),
                cutting("V3", "2027-01-03T10:00:00", 0, 4, 10));
        ConsistencySummaryView synthetic = new ConsistencySummaryView(
                3,
                List.of(
                        new PairwiseConsistencyView("V1", "V2", 0.9),
                        new PairwiseConsistencyView("V1", "V3", 0.9),
                        new PairwiseConsistencyView("V2", "V3", 0.1)),
                0.1, 0.6333, false);
        assertEquals("V1", AdjudicationRules.defaultBaseVersionId(
                AdjudicationRules.STAGE_CUTTING, cuttingSubmissions, synthetic));

        List<AdjudicationSubmissionView> tiedSubmissions = List.of(
                cutting("V1", "2027-01-01T10:00:00", 0, 2, 10),
                cutting("V2", "2027-01-01T10:00:00", 0, 3, 10));
        ConsistencySummaryView tied = new ConsistencySummaryView(
                2, List.of(new PairwiseConsistencyView("V1", "V2", 0.9)),
                0.9, 0.9, true);
        assertEquals("V2", AdjudicationRules.defaultBaseVersionId(
                AdjudicationRules.STAGE_CUTTING, tiedSubmissions, tied));

        List<AdjudicationSubmissionView> elementSubmissions = List.of(
                element("E1", "2027-01-01T10:00:00",
                        new ElementAssignment("K1", "IS", null), new ElementAssignment("K2", "IS", null)),
                element("E2", "2027-01-02T10:00:00",
                        new ElementAssignment("K1", "AS", null), new ElementAssignment("K2", "IS", null)));
        assertEquals("E2", AdjudicationRules.defaultBaseVersionId(
                AdjudicationRules.STAGE_ELEMENT, elementSubmissions, null));
    }

    @Test
    @DisplayName("010 AC-02 差异项给出含/不含边界与差异 id")
    void cuttingDiffItems() {
        AdjudicationSubmissionView a = cutting("V1", "2027-01-01T10:00:00", 0, 1, 2, 3, 10);
        AdjudicationSubmissionView b = cutting("V2", "2027-01-01T11:00:00", 0, 1, 2, 4, 10);
        var diffs = AdjudicationRules.cuttingDiffItems(List.of(a, b));
        assertEquals(2, diffs.size());
        assertEquals("boundary:3", diffs.get(0).id());
        assertEquals(List.of("V1"), diffs.get(0).versionIdsWith());
        assertEquals(List.of("V2"), diffs.get(0).versionIdsWithout());
        assertEquals("boundary:4", diffs.get(1).id());
    }

    private static AdjudicationSubmissionView cutting(
            String versionId, String submittedAt, int... boundaries) {
        List<StageCuttingUnit> units = new ArrayList<>();
        for (int index = 0; index < boundaries.length - 1; index++) {
            units.add(new StageCuttingUnit(
                    versionId + "-" + index, index + 1, boundaries[index], boundaries[index + 1]));
        }
        return new AdjudicationSubmissionView(
                versionId, "U" + versionId, "作者" + versionId, submittedAt,
                AdjudicationRules.STAGE_CUTTING, units, null, null, null);
    }

    private static AdjudicationSubmissionView element(
            String versionId, String submittedAt, ElementAssignment... assignments) {
        return new AdjudicationSubmissionView(
                versionId, "U" + versionId, "作者" + versionId, submittedAt,
                AdjudicationRules.STAGE_ELEMENT, null, List.of(assignments), null, null);
    }

    private static AdjudicationSubmissionView relation(
            String versionId, String submittedAt, AnnotationRelation relation, Object layout) {
        return new AdjudicationSubmissionView(
                versionId, "U" + versionId, "作者" + versionId, submittedAt,
                AdjudicationRules.STAGE_RELATION, null, null, List.of(relation), null);
    }

    private static AnnotationRelation relation(
            String key, String kind, AnnotationRelationOperand... operands) {
        return new AnnotationRelation(key, kind, List.of(operands));
    }

    private static AnnotationRelationOperand operand(String kind, String key) {
        return new AnnotationRelationOperand(kind, key);
    }
}

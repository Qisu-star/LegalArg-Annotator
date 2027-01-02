package com.legalarg.annotator.modules.adjudication.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.legalarg.annotator.common.annotation.AnnotationRelation;
import com.legalarg.annotator.common.annotation.AnnotationRelationOperand;
import com.legalarg.annotator.common.annotation.ElementAssignment;
import com.legalarg.annotator.common.annotation.StageCuttingUnit;
import com.legalarg.annotator.common.annotation.StageElement;
import com.legalarg.annotator.common.annotation.StageSnapshot;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationCuttingUnit;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationResultView;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationSubmissionView;
import com.legalarg.annotator.modules.adjudication.dto.SourceMappingView;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class AdjudicationAssemblerTest {

    @Test
    @DisplayName("010 AC-06/AC-07 切割来源区分继承、来源版本与裁定者编辑，并生成稳定快照")
    void assemblesCuttingSources() {
        AdjudicationSubmissionView base = cutting("B1", 0, 2, 6);
        AdjudicationSubmissionView other = cutting("B2", 0, 2, 4, 6);
        AdjudicationResultView result = new AdjudicationResultView(
                List.of(
                        new AdjudicationCuttingUnit(0, 1),
                        new AdjudicationCuttingUnit(1, 2),
                        new AdjudicationCuttingUnit(2, 4),
                        new AdjudicationCuttingUnit(4, 6)),
                null, null, null);
        AdjudicationAssembler.AssemblyResult assembly = AdjudicationAssembler.assemble(
                AdjudicationRules.STAGE_CUTTING, result, null,
                List.of(base, other), "B1");
        assertEquals(4, assembly.snapshot().cuttingUnits().size());
        assertEquals("B2-3", assembly.snapshot().cuttingUnits().get(3).key());
        Map<String, SourceMappingView> byRef = assembly.currentStageMappings().stream()
                .collect(Collectors.toMap(SourceMappingView::objectRef, value -> value));
        assertEquals(26, assembly.snapshot().cuttingUnits().get(0).key().length());
        assertEquals(26, assembly.snapshot().cuttingUnits().get(1).key().length());
        long inherited = byRef.values().stream()
                .filter(value -> "inherited".equals(value.sourceType())).count();
        long version = byRef.values().stream()
                .filter(value -> "version".equals(value.sourceType())).count();
        long adjudicator = byRef.values().stream()
                .filter(value -> "adjudicator".equals(value.sourceType())).count();
        assertEquals(0, inherited);
        assertEquals(2, version);
        assertEquals(2, adjudicator);
        assertTrue(assembly.adoptedVersionIds().contains("B1"));
        assertTrue(assembly.adoptedVersionIds().contains("B2"));
    }

    @Test
    @DisplayName("010 AC-06 要素拼装沿用上一阶段切割快照并逐要素推导来源")
    void assemblesElementSources() {
        StageSnapshot prior = new StageSnapshot(
                "cutting",
                List.of(
                        new StageCuttingUnit("K1", 1, 0, 2),
                        new StageCuttingUnit("K2", 2, 2, 4),
                        new StageCuttingUnit("K3", 3, 4, 6)),
                List.of(), List.of(), null);
        AdjudicationSubmissionView base = element("B1",
                new ElementAssignment("K1", "GM", "GM-L"),
                new ElementAssignment("K2", "IS", null),
                new ElementAssignment("K3", "SM", "SM"));
        AdjudicationSubmissionView other = element("B2",
                new ElementAssignment("K1", "SM", "SM-C"),
                new ElementAssignment("K2", "AS", null),
                new ElementAssignment("K3", "SF", null));
        AdjudicationResultView result = new AdjudicationResultView(
                null,
                List.of(
                        new ElementAssignment("K1", "GM", "GM-L"),
                        new ElementAssignment("K2", "AS", null),
                        new ElementAssignment("K3", "GF", null)),
                null, null);
        AdjudicationAssembler.AssemblyResult assembly = AdjudicationAssembler.assemble(
                AdjudicationRules.STAGE_ELEMENT, result, prior,
                List.of(base, other), "B1");
        Map<String, SourceMappingView> byRef = assembly.currentStageMappings().stream()
                .collect(Collectors.toMap(SourceMappingView::objectRef, value -> value));
        assertEquals("inherited", byRef.get("element:K1").sourceType());
        assertEquals("version", byRef.get("element:K2").sourceType());
        assertEquals("B2", byRef.get("element:K2").sourceVersionId());
        assertEquals("adjudicator", byRef.get("element:K3").sourceType());
        assertEquals(3, assembly.snapshot().elements().size());
        assertEquals("GF", assembly.snapshot().elements().get(2).primaryTag());
        assertTrue(assembly.adoptedVersionIds().contains("B2"));
    }

    @Test
    @DisplayName("010 BR-07 关系来源按规范化表达式推导，位置顺序保留")
    void assemblesRelationSources() {
        StageSnapshot prior = new StageSnapshot(
                "element",
                List.of(
                        new StageCuttingUnit("K1", 1, 0, 2),
                        new StageCuttingUnit("K2", 2, 2, 4),
                        new StageCuttingUnit("K3", 3, 4, 6)),
                List.of(
                        new StageElement("K1", 1, 0, 2, "IS", null),
                        new StageElement("K2", 2, 2, 4, "IS", null),
                        new StageElement("K3", 3, 4, 6, "IS", null)),
                List.of(), null);
        AdjudicationSubmissionView base = relation("B1",
                relation("base1", "S", "K1", "K2"));
        AdjudicationSubmissionView other = relation("B2",
                relation("other1", "S", "K1", "K3"));
        AdjudicationResultView result = new AdjudicationResultView(
                null, null,
                List.of(
                        relation("F1", "S", "K1", "K2"),
                        relation("F2", "S", "K1", "K3"),
                        relation("F3", "J", "K2", "K3")),
                null);
        AdjudicationAssembler.AssemblyResult assembly = AdjudicationAssembler.assemble(
                AdjudicationRules.STAGE_RELATION, result, prior,
                List.of(base, other), "B1");
        Map<String, SourceMappingView> byRef = assembly.currentStageMappings().stream()
                .collect(Collectors.toMap(SourceMappingView::objectRef, value -> value));
        assertEquals("inherited", byRef.get("relation:F1").sourceType());
        assertEquals("version", byRef.get("relation:F2").sourceType());
        assertEquals("adjudicator", byRef.get("relation:F3").sourceType());
        assertEquals(3, assembly.snapshot().relations().size());
        assertNull(assembly.snapshot().layout());
        assertEquals("K1", assembly.snapshot().cuttingUnits().get(0).key());
    }

    private static AdjudicationSubmissionView cutting(String versionId, int... boundaries) {
        List<StageCuttingUnit> units = new java.util.ArrayList<>();
        for (int index = 0; index < boundaries.length - 1; index++) {
            units.add(new StageCuttingUnit(
                    versionId + "-" + (index + 1), index + 1,
                    boundaries[index], boundaries[index + 1]));
        }
        return new AdjudicationSubmissionView(
                versionId, "U" + versionId, "作者", "2027-01-01T10:00:00",
                AdjudicationRules.STAGE_CUTTING, units, null, null, null);
    }

    private static AdjudicationSubmissionView element(
            String versionId, ElementAssignment... assignments) {
        return new AdjudicationSubmissionView(
                versionId, "U" + versionId, "作者", "2027-01-01T10:00:00",
                AdjudicationRules.STAGE_ELEMENT, null, List.of(assignments), null, null);
    }

    private static AdjudicationSubmissionView relation(
            String versionId, AnnotationRelation relation) {
        return new AdjudicationSubmissionView(
                versionId, "U" + versionId, "作者", "2027-01-01T10:00:00",
                AdjudicationRules.STAGE_RELATION, null, null, List.of(relation), null);
    }

    private static AnnotationRelation relation(
            String key, String kind, String left, String right) {
        return new AnnotationRelation(key, kind, List.of(
                new AnnotationRelationOperand("element", left),
                new AnnotationRelationOperand("element", right)));
    }
}

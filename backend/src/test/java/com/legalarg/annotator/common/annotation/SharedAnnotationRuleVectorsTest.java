package com.legalarg.annotator.common.annotation;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalarg.annotator.modules.adjudication.domain.AdjudicationAssembler;
import com.legalarg.annotator.modules.adjudication.domain.AdjudicationRules;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationCuttingUnit;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationResultView;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationSubmissionView;
import com.legalarg.annotator.modules.adjudication.dto.SourceMappingView;
import com.legalarg.annotator.modules.annotation.domain.ElementValidator;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 跨语言共享规则向量（testdata/annotation/shared-rules.json）。
 *
 * <p>后端消费标签目录、完整标签校验、关系规则、切割 F1 与来源映射；前端
 * sharedAnnotationRules.spec.ts 消费同一文件的子类型与关系表达式。任何一侧规则变化都必须
 * 同时让两份测试通过。</p>
 */
class SharedAnnotationRuleVectorsTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final JsonNode VECTORS = loadVectors();
    private static final StageElement BASE_ELEMENT = new StageElement("K1", 1, 0, 2, null, null);

    private static JsonNode loadVectors() {
        Path directory = Path.of(System.getProperty("user.dir")).toAbsolutePath();
        for (int depth = 0; depth < 6 && directory != null; depth++) {
            Path candidate = directory.resolve("testdata")
                    .resolve("annotation")
                    .resolve("shared-rules.json");
            if (Files.isRegularFile(candidate)) {
                try {
                    return MAPPER.readTree(Files.readString(candidate, StandardCharsets.UTF_8));
                } catch (IOException exception) {
                    throw new UncheckedIOException("无法读取共享测试向量 " + candidate, exception);
                }
            }
            directory = directory.getParent();
        }
        throw new IllegalStateException("未找到 testdata/annotation/shared-rules.json");
    }

    @Test
    @DisplayName("008/009/014/015 共享向量：指南标签目录、子类型与完整标签提交规则")
    void tagVectorsFollowSharedCatalogAndElementValidation() {
        for (JsonNode vector : VECTORS.withArray("tagAllowedCases")) {
            String name = vector.get("name").asText();
            List<String> guideTags = textList(vector.get("guideTags"));
            assertEquals(
                    vector.get("allowed").asBoolean(),
                    AnnotationTagCatalog.isTagAllowedByGuide(text(vector, "primaryTag"), guideTags),
                    name);
        }
        for (JsonNode vector : VECTORS.withArray("subTypeCases")) {
            String name = vector.get("name").asText();
            String primaryTag = text(vector, "primaryTag");
            assertEquals(
                    vector.get("valid").asBoolean(),
                    AnnotationTagCatalog.isValidSubType(primaryTag, text(vector, "subType")),
                    name);
            assertEquals(
                    vector.get("valid").asBoolean(),
                    AnnotationTagCatalog.subTypesOf(primaryTag).contains(text(vector, "subType")),
                    name);
        }
        for (JsonNode vector : VECTORS.withArray("labelCases")) {
            String name = vector.get("name").asText();
            List<ElementAssignment> assignments = List.of(new ElementAssignment(
                    "K1", text(vector, "primaryTag"), text(vector, "subType")));
            List<StageElement> base = List.of(BASE_ELEMENT);
            List<String> guideTags = textList(vector.get("guideTags"));
            if (vector.get("valid").asBoolean()) {
                assertDoesNotThrow(
                        () -> ElementValidator.validateSubmit(assignments, base, guideTags), name);
            } else {
                assertThrows(
                        AnnotationRuleException.class,
                        () -> ElementValidator.validateSubmit(assignments, base, guideTags),
                        name);
            }
        }
    }

    @Test
    @DisplayName("009/015 共享向量：关系元数、引用完整性、嵌套原序与规范化")
    void relationVectorsMatchSharedRules() {
        for (JsonNode vector : VECTORS.withArray("relationCases")) {
            String name = vector.get("name").asText();
            List<String> elementKeys = textList(vector.get("elementKeys"));
            List<AnnotationRelation> relations = new ArrayList<>();
            for (JsonNode relationNode : vector.withArray("relations")) {
                List<AnnotationRelationOperand> operands = new ArrayList<>();
                for (JsonNode operandNode : relationNode.withArray("operands")) {
                    operands.add(new AnnotationRelationOperand(
                            text(operandNode, "kind"), text(operandNode, "key")));
                }
                relations.add(new AnnotationRelation(
                        text(relationNode, "key"), text(relationNode, "kind"), operands));
            }
            if (!vector.get("valid").asBoolean()) {
                assertThrows(
                        AnnotationRuleException.class,
                        () -> AnnotationRelationRules.validate(relations, elementKeys),
                        name);
                continue;
            }
            assertDoesNotThrow(() -> AnnotationRelationRules.validate(relations, elementKeys), name);
            assertEquals(
                    textMap(vector.get("expressions")),
                    AnnotationRelationRules.expressions(relations, elementKeys, false),
                    name + " 原序表达式");
            assertEquals(
                    textMap(vector.get("normalizedExpressions")),
                    AnnotationRelationRules.expressions(relations, elementKeys, true),
                    name + " 规范化表达式");
        }
    }

    @Test
    @DisplayName("010 共享向量：切割边界 F1 含起止点并覆盖 0.80 边界")
    void cuttingF1VectorsMatchSharedScore() {
        for (JsonNode vector : VECTORS.withArray("cuttingF1Cases")) {
            String name = vector.get("name").asText();
            List<StageCuttingUnit> left = units(vector.get("leftBoundaries"), "L");
            List<StageCuttingUnit> right = units(vector.get("rightBoundaries"), "R");
            assertEquals(
                    vector.get("expected").asDouble(),
                    AdjudicationRules.cuttingPairScore(left, right),
                    1e-12,
                    name);
        }
    }

    @Test
    @DisplayName("010 共享向量：来源映射区分 inherited/version/adjudicator 并保留 adopted 版本")
    void sourceMappingVectorMatchesAssembler() {
        for (JsonNode vector : VECTORS.withArray("sourceMappingCases")) {
            String name = vector.get("name").asText();
            List<AdjudicationSubmissionView> submissions = new ArrayList<>();
            for (JsonNode submissionNode : vector.withArray("submissions")) {
                submissions.add(new AdjudicationSubmissionView(
                        text(submissionNode, "versionId"),
                        text(submissionNode, "authorId"),
                        text(submissionNode, "authorName"),
                        "2027-01-01T10:00:00",
                        AdjudicationRules.STAGE_CUTTING,
                        units(submissionNode.get("units")),
                        null,
                        null,
                        null));
            }
            List<AdjudicationCuttingUnit> resultUnits = new ArrayList<>();
            for (JsonNode unit : vector.withArray("resultUnits")) {
                resultUnits.add(new AdjudicationCuttingUnit(
                        unit.get("start").asInt(), unit.get("end").asInt()));
            }
            AdjudicationAssembler.AssemblyResult assembly = AdjudicationAssembler.assemble(
                    AdjudicationRules.STAGE_CUTTING,
                    new AdjudicationResultView(resultUnits, null, null, null),
                    null,
                    submissions,
                    text(vector, "baseVersionId"));

            Map<String, SourceMappingView> mappings = assembly.currentStageMappings().stream()
                    .collect(Collectors.toMap(SourceMappingView::objectRef, value -> value));
            for (JsonNode expected : vector.withArray("expectedSources")) {
                int start = expected.get("start").asInt();
                int end = expected.get("end").asInt();
                StageCuttingUnit finalUnit = assembly.snapshot().cuttingUnits().stream()
                        .filter(unit -> unit.start() == start && unit.end() == end)
                        .findFirst()
                        .orElseThrow(() -> new AssertionError(name + " 缺少最终单元 " + start + ":" + end));
                SourceMappingView mapping = mappings.get("unit:" + finalUnit.key());
                assertNotNull(mapping, name + " 缺少来源映射 " + start + ":" + end);
                assertEquals(text(expected, "sourceType"), mapping.sourceType(), name + " " + start + ":" + end);
                assertEquals(
                        text(expected, "sourceVersionId"),
                        mapping.sourceVersionId(),
                        name + " " + start + ":" + end);
            }
            Set<String> adopted = new LinkedHashSet<>(textList(vector.get("expectedAdoptedVersionIds")));
            assertEquals(adopted, assembly.adoptedVersionIds(), name + " adopted 版本");
            assertEquals(
                    resultUnits.size(),
                    assembly.snapshot().cuttingUnits().size(),
                    name + " 最终单元数量");
        }
    }

    private static List<StageCuttingUnit> units(JsonNode boundaries, String prefix) {
        List<StageCuttingUnit> units = new ArrayList<>();
        for (int index = 0; index < boundaries.size() - 1; index++) {
            int start = boundaries.get(index).asInt();
            int end = boundaries.get(index + 1).asInt();
            units.add(new StageCuttingUnit(prefix + "-" + (index + 1), index + 1, start, end));
        }
        return units;
    }

    private static List<StageCuttingUnit> units(JsonNode unitNodes) {
        List<StageCuttingUnit> units = new ArrayList<>();
        for (JsonNode unit : unitNodes) {
            units.add(new StageCuttingUnit(
                    text(unit, "key"),
                    unit.get("seq").asInt(),
                    unit.get("start").asInt(),
                    unit.get("end").asInt()));
        }
        return units;
    }

    private static List<String> textList(JsonNode node) {
        List<String> values = new ArrayList<>();
        for (JsonNode value : node) {
            values.add(value.asText());
        }
        return values;
    }

    private static Map<String, String> textMap(JsonNode node) {
        Map<String, String> values = new LinkedHashMap<>();
        node.fields().forEachRemaining(entry -> values.put(entry.getKey(), entry.getValue().asText()));
        return values;
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value == null || value.isNull() ? null : value.asText();
    }
}

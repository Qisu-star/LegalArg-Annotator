package com.legalarg.annotator.modules.export.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalarg.annotator.common.annotation.AnnotationRelation;
import com.legalarg.annotator.common.annotation.AnnotationRelationOperand;
import com.legalarg.annotator.common.annotation.StageCuttingUnit;
import com.legalarg.annotator.common.annotation.StageElement;
import com.legalarg.annotator.modules.export.dto.DocumentResultView;
import com.legalarg.annotator.modules.export.dto.GuideVersionView;
import com.legalarg.annotator.modules.export.dto.SourceMappingView;
import com.legalarg.annotator.modules.export.dto.TaskResultView;
import com.legalarg.annotator.modules.export.entity.DiagramAsset;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class ExportContentBuilderTest {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final ExportContentBuilder builder = new ExportContentBuilder(objectMapper);

    @Test
    @DisplayName("012 AC-06/AC-10 JSON 导出含全文、索引、标签、关系表达式与来源映射")
    void buildsJson() throws Exception {
        byte[] bytes = builder.buildData(
                "JSON", result(), "裁定者", LocalDateTime.of(2027, 1, 2, 12, 0));
        JsonNode root = objectMapper.readTree(bytes);
        assertEquals("任务", root.get("taskName").asText());
        assertEquals("1.2", root.get("guide").get("version").asText());
        assertEquals("裁定者", root.get("exportedBy").asText());
        JsonNode document = root.get("documents").get(0);
        assertEquals("甲乙丙丁", document.get("fullText").asText());
        assertEquals(0, document.get("reasoningStart").asInt());
        assertEquals(4, document.get("reasoningEnd").asInt());
        assertEquals(0, document.get("cuttingUnits").get(0).get("start").asInt());
        assertEquals("GM-L", document.get("elements").get(0).get("subType").asText());
        assertEquals("S(P1, P2)", document.get("relations").get(0).get("expression").asText());
        assertEquals("S(P1, P2)", document.get("relations").get(0).get("normalizedExpression").asText());
        assertEquals("unit:K1", document.get("sourceMappings").get(0).get("objectRef").asText());
        assertTrue(document.get("sourceMappings").size() >= 1);
        assertEquals(1, document.get("layout").get("x").asInt());
    }

    @Test
    @DisplayName("012 AC-06 负责人可读 XLSX：切割、要素、关系与来源工作表")
    void buildsXlsx() throws Exception {
        byte[] bytes = builder.buildData(
                "XLSX", result(), "裁定者", LocalDateTime.of(2027, 1, 2, 12, 0));
        try (XSSFWorkbook workbook = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            Sheet cutting = workbook.getSheet("切割单元");
            assertNotNull(cutting);
            assertEquals("文书", cutting.getRow(0).getCell(0).getStringCellValue());
            assertEquals("甲乙丙丁".length(), 4);
            assertEquals("甲乙", cutting.getRow(1).getCell(2).getStringCellValue());
            assertEquals(0.0, cutting.getRow(1).getCell(3).getNumericCellValue());
            assertEquals(2.0, cutting.getRow(1).getCell(4).getNumericCellValue());
            assertTrue(cutting.getRow(1).getCell(5).getStringCellValue().contains("继承"));

            Sheet elements = workbook.getSheet("要素");
            assertEquals("GM-L", elements.getRow(1).getCell(6).getStringCellValue());
            Sheet relations = workbook.getSheet("关系");
            assertEquals("S(P1, P2)", relations.getRow(1).getCell(4).getStringCellValue());
            assertEquals("S(P1, P2)", relations.getRow(1).getCell(5).getStringCellValue());
            assertNotNull(workbook.getSheet("来源映射"));
        }
    }

    @Test
    @DisplayName("012 BR-11/AC-12 多张图示打包 ZIP，单张图示原样输出")
    void packagesImages(@TempDir Path tempDir) throws Exception {
        ExportStorage storage = new ExportStorage(tempDir.toString());
        String path1 = storage.writeUpload("U1", "A1", new byte[]{1, 2});
        String path2 = storage.writeUpload("U1", "A2", new byte[]{3, 4, 5});
        List<DiagramAsset> assets = List.of(asset("A1", "图1.png", 1, path1),
                asset("A2", "图1.png", 2, path2));
        byte[] zipBytes = builder.buildImageArtifact("PNG", assets, storage);
        List<String> names = new ArrayList<>();
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(zipBytes))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                names.add(entry.getName());
            }
        }
        assertEquals(List.of("图1.png", "图1(1).png"), names);

        byte[] single = builder.buildImageArtifact("PNG", List.of(assets.get(0)), storage);
        assertEquals(2, single.length);
        assertEquals("application/zip", ExportContentBuilder.artifactMime("PNG", 2));
        assertEquals("image/png", ExportContentBuilder.artifactMime("PNG", 1));
        assertEquals("xlsx",
                ExportContentBuilder.artifactExtension("XLSX", 0));
        assertEquals("zip", ExportContentBuilder.artifactExtension("JPG", 2));
    }

    private static DiagramAsset asset(String id, String name, int seq, String path) {
        DiagramAsset asset = new DiagramAsset();
        asset.setId(id);
        asset.setFileName(name);
        asset.setSeq(seq);
        asset.setStoragePath(path);
        return asset;
    }

    private TaskResultView result() {
        JsonNode layout = objectMapper.createObjectNode().put("x", 1);
        List<AnnotationRelationOperand> operands = List.of(
                new AnnotationRelationOperand("element", "K1"),
                new AnnotationRelationOperand("element", "K2"));
        return new TaskResultView(
                "T1",
                "任务",
                "completed",
                "2027-01-02T12:00:00",
                new GuideVersionView("G1", "指南", "1.2"),
                List.of(new DocumentResultView(
                        "D1",
                        "文书一",
                        "甲乙丙丁",
                        0,
                        4,
                        "A1",
                        "2027-01-02T11:00:00",
                        List.of(
                                new StageCuttingUnit("K1", 1, 0, 2),
                                new StageCuttingUnit("K2", 2, 2, 4)),
                        List.of(
                                new StageElement("K1", 1, 0, 2, "GM", "GM-L"),
                                new StageElement("K2", 2, 2, 4, "IS", null)),
                        List.of(new AnnotationRelation("R1", "S", operands)),
                        layout,
                        List.of(
                                new SourceMappingView("unit:K1", "inherited", "V0"),
                                new SourceMappingView("element:K1", "version", "V2"),
                                new SourceMappingView("relation:R1", "adjudicator", null)))));
    }
}

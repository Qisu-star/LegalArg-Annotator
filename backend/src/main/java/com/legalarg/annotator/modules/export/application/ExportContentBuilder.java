package com.legalarg.annotator.modules.export.application;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.legalarg.annotator.common.annotation.AnnotationRelation;
import com.legalarg.annotator.common.annotation.AnnotationRelationRules;
import com.legalarg.annotator.common.annotation.ElementAssignment;
import com.legalarg.annotator.common.annotation.StageCuttingUnit;
import com.legalarg.annotator.common.annotation.StageElement;
import com.legalarg.annotator.modules.export.domain.ExportNaming;
import com.legalarg.annotator.modules.export.dto.DocumentResultView;
import com.legalarg.annotator.modules.export.dto.SourceMappingView;
import com.legalarg.annotator.modules.export.dto.TaskResultView;
import com.legalarg.annotator.modules.export.entity.DiagramAsset;
import com.github.f4b6a3.ulid.UlidCreator;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Component;

/**
 * 012 数据文件生成（XLSX/JSON）与图片资产打包。图片内容不由服务端重绘，服务端只打包已上传文件。
 */
@Component
public class ExportContentBuilder {

    private static final int EXCEL_CELL_LIMIT = 32767;

    private final ObjectMapper objectMapper;

    public ExportContentBuilder(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public byte[] buildData(
            String format, TaskResultView result, String exportedByName, LocalDateTime exportedAt) {
        return ExportNaming.XLSX.equals(format)
                ? buildXlsx(result, exportedByName, exportedAt)
                : buildJson(result, exportedByName, exportedAt);
    }

    private byte[] buildJson(TaskResultView result, String exportedByName, LocalDateTime exportedAt) {
        ObjectNode root = objectMapper.valueToTree(result);
        root.put("exportedBy", exportedByName);
        root.put("exportedAt", exportedAt.toString());
        for (int documentIndex = 0; documentIndex < result.documents().size(); documentIndex++) {
            DocumentResultView document = result.documents().get(documentIndex);
            ObjectNode documentNode = (ObjectNode) root.get("documents").get(documentIndex);
            ArrayNode relationsNode = (ArrayNode) documentNode.get("relations");
            if (relationsNode != null && !relationsNode.isEmpty()) {
                List<String> elementOrder = elementOrder(document.elements());
                Map<String, String> original = AnnotationRelationRules.expressions(
                        document.relations(), elementOrder, false);
                Map<String, String> normalized = AnnotationRelationRules.expressions(
                        document.relations(), elementOrder, true);
                for (int relationIndex = 0; relationIndex < relationsNode.size(); relationIndex++) {
                    ObjectNode relationNode = (ObjectNode) relationsNode.get(relationIndex);
                    String key = relationNode.path("key").asText();
                    relationNode.put("expression", original.get(key));
                    relationNode.put("normalizedExpression", normalized.get(key));
                }
            }
        }
        try {
            return objectMapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(root);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("JSON 导出生成失败", exception);
        }
    }

    private byte[] buildXlsx(TaskResultView result, String exportedByName, LocalDateTime exportedAt) {
        try (Workbook workbook = new XSSFWorkbook();
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            CellStyle headerStyle = headerStyle(workbook);
            Sheet metadata = workbook.createSheet("元数据");
            int metaRow = 0;
            metaRow = writeRow(metadata, metaRow, headerStyle, "字段", "值");
            metaRow = writeRow(metadata, metaRow, headerStyle, "任务", result.taskName());
            metaRow = writeRow(metadata, metaRow, headerStyle, "任务 ID", result.taskId());
            if (result.guide() != null) {
                metaRow = writeRow(metadata, metaRow, headerStyle, "指南", result.guide().name());
                metaRow = writeRow(metadata, metaRow, headerStyle, "指南版本", result.guide().version());
            }
            metaRow = writeRow(metadata, metaRow, headerStyle, "导出人", exportedByName);
            metaRow = writeRow(metadata, metaRow, headerStyle, "导出时间", exportedAt.toString());
            for (DocumentResultView document : result.documents()) {
                writeRow(metadata, metaRow++, headerStyle, "文书最终版本 " + document.name(),
                        document.finalAdjudicationVersionId());
            }
            setWidths(metadata, 24, 64);

            Sheet cutting = workbook.createSheet("切割单元");
            writeRow(cutting, 0, headerStyle,
                    "文书", "序号", "原文", "起始字符索引", "结束字符索引", "来源");
            int cuttingRow = 1;
            Sheet elements = workbook.createSheet("要素");
            writeRow(elements, 0, headerStyle,
                    "文书", "序号", "原文", "起始字符索引", "结束字符索引", "一级标签", "二级标签", "来源");
            int elementRow = 1;
            Sheet relations = workbook.createSheet("关系");
            writeRow(relations, 0, headerStyle,
                    "文书", "关系键", "类型", "操作数", "表达式", "规范化表达式", "来源");
            int relationRow = 1;
            Sheet mappings = workbook.createSheet("来源映射");
            writeRow(mappings, 0, headerStyle,
                    "文书", "对象引用", "来源类型", "来源版本");
            int mappingRow = 1;

            for (DocumentResultView document : result.documents()) {
                Map<String, SourceMappingView> mappingByRef = document.sourceMappings().stream()
                        .collect(Collectors.toMap(SourceMappingView::objectRef, value -> value, (left, right) -> left,
                                LinkedHashMap::new));
                for (StageCuttingUnit unit : document.cuttingUnits().stream()
                        .sorted(Comparator.comparingInt(StageCuttingUnit::seq)).toList()) {
                    writeRow(cutting, cuttingRow++, headerStyle,
                            document.name(),
                            unit.seq(),
                            excerpt(document.fullText(), unit.start(), unit.end()),
                            unit.start(),
                            unit.end(),
                            sourceDisplay(mappingByRef.get("unit:" + unit.key())));
                }
                List<String> elementOrder = elementOrder(document.elements());
                Map<String, String> originalExpressions = AnnotationRelationRules.expressions(
                        document.relations(), elementOrder, false);
                Map<String, String> normalizedExpressions = AnnotationRelationRules.expressions(
                        document.relations(), elementOrder, true);
                for (StageElement element : document.elements().stream()
                        .sorted(Comparator.comparingInt(StageElement::seq)).toList()) {
                    writeRow(elements, elementRow++, headerStyle,
                            document.name(),
                            element.seq(),
                            excerpt(document.fullText(), element.start(), element.end()),
                            element.start(),
                            element.end(),
                            element.primaryTag(),
                            element.subType(),
                            sourceDisplay(mappingByRef.get("element:" + element.key())));
                }
                for (AnnotationRelation relation : document.relations()) {
                    writeRow(relations, relationRow++, headerStyle,
                            document.name(),
                            relation.key(),
                            relation.kind(),
                            relation.operands().stream()
                                    .map(operand -> operand.kind() + ":" + operand.key())
                                    .collect(Collectors.joining(", ")),
                            originalExpressions.get(relation.key()),
                            normalizedExpressions.get(relation.key()),
                            sourceDisplay(mappingByRef.get("relation:" + relation.key())));
                }
                for (SourceMappingView mapping : document.sourceMappings()) {
                    writeRow(mappings, mappingRow++, headerStyle,
                            document.name(),
                            mapping.objectRef(),
                            mapping.sourceType(),
                            mapping.sourceVersionId());
                }
            }
            setWidths(cutting, 24, 8, 64, 14, 14, 32);
            setWidths(elements, 24, 8, 64, 14, 14, 14, 16, 32);
            setWidths(relations, 24, 22, 10, 32, 44, 48, 32);
            setWidths(mappings, 24, 28, 16, 30);
            workbook.write(output);
            return output.toByteArray();
        } catch (IOException exception) {
            throw new IllegalStateException("Excel 导出生成失败", exception);
        }
    }

    public byte[] buildImageArtifact(
            String format, List<DiagramAsset> assets, ExportStorage storage) {
        if (assets == null || assets.isEmpty()) {
            throw new IllegalStateException("图示上传资产为空");
        }
        if (assets.size() == 1) {
            return storage.read(assets.get(0).getStoragePath());
        }
        try (ByteArrayOutputStream output = new ByteArrayOutputStream();
             ZipOutputStream zip = new ZipOutputStream(output)) {
            Set<String> usedNames = new HashSet<>();
            for (DiagramAsset asset : assets) {
                String name = uniqueEntryName(asset.getFileName(), format, usedNames);
                zip.putNextEntry(new ZipEntry(name));
                zip.write(storage.read(asset.getStoragePath()));
                zip.closeEntry();
            }
            zip.finish();
            return output.toByteArray();
        } catch (IOException exception) {
            throw new IllegalStateException("图示压缩包生成失败", exception);
        }
    }

    public static String artifactMime(String format, int assetCount) {
        if (ExportNaming.isImage(format) && assetCount > 1) {
            return "application/zip";
        }
        return ExportNaming.mimeType(format);
    }

    public static String artifactExtension(String format, int assetCount) {
        if (ExportNaming.isImage(format) && assetCount > 1) {
            return "zip";
        }
        return ExportNaming.extensionForArtifact(format, assetCount);
    }

    /**
     * 单个 PNG/JPG/SVG 文件直接用格式扩展名；多个文件打包为 ZIP，ZIP 内条目名保留
     * 上传文件名并补齐格式扩展名，重复名以 (1)/(2) 区分。
     */
    private static String uniqueEntryName(String original, String format, Set<String> usedNames) {
        String name = ExportNaming.sanitizeUploadedName(original);
        String lower = name.toLowerCase(Locale.ROOT);
        String extension = ExportNaming.extensionForArtifact(format, 1);
        if (!(lower.endsWith(".png") || lower.endsWith(".jpg") || lower.endsWith(".jpeg")
                || lower.endsWith(".svg"))) {
            name = name + "." + extension;
        }
        String base = name;
        String suffix = "";
        int dot = name.lastIndexOf('.');
        if (dot > 0) {
            base = name.substring(0, dot);
            suffix = name.substring(dot);
        }
        String candidate = base + suffix;
        int index = 1;
        while (usedNames.contains(candidate.toLowerCase(Locale.ROOT))) {
            candidate = base + "(" + index++ + ")" + suffix;
        }
        usedNames.add(candidate.toLowerCase(Locale.ROOT));
        return candidate;
    }

    private static List<String> elementOrder(List<StageElement> elements) {
        return elements.stream().sorted(Comparator.comparingInt(StageElement::seq))
                .map(StageElement::key).toList();
    }

    private static String sourceDisplay(SourceMappingView mapping) {
        if (mapping == null) {
            return "";
        }
        return switch (mapping.sourceType()) {
            case "inherited" -> "继承" + suffix(mapping.sourceVersionId());
            case "version" -> "来源版本" + suffix(mapping.sourceVersionId());
            case "adjudicator" -> "裁定者编辑";
            default -> mapping.sourceType() + suffix(mapping.sourceVersionId());
        };
    }

    private static String suffix(String sourceVersionId) {
        return sourceVersionId == null || sourceVersionId.isBlank()
                ? "" : " (" + sourceVersionId + ")";
    }

    private static String excerpt(String fullText, int start, int end) {
        if (fullText == null || start < 0 || end < start || end > fullText.length()) {
            return "";
        }
        return fullText.substring(start, end);
    }

    private CellStyle headerStyle(Workbook workbook) {
        CellStyle style = workbook.createCellStyle();
        Font font = workbook.createFont();
        font.setBold(true);
        style.setFont(font);
        return style;
    }

    private int writeRow(Sheet sheet, int rowIndex, CellStyle style, Object... values) {
        Row row = sheet.createRow(rowIndex);
        for (int index = 0; index < values.length; index++) {
            Cell cell = row.createCell(index);
            Object value = values[index];
            if (index == 0 && rowIndex == 0) {
                cell.setCellStyle(style);
            }
            if (value == null) {
                cell.setBlank();
            } else if (value instanceof Number number) {
                cell.setCellValue(number.doubleValue());
            } else {
                cell.setCellValue(safeCellText(String.valueOf(value)));
            }
        }
        return rowIndex + 1;
    }

    private String safeCellText(String value) {
        if (value.length() <= EXCEL_CELL_LIMIT) {
            return value;
        }
        return value.substring(0, EXCEL_CELL_LIMIT - 1) + "…";
    }

    private void setWidths(Sheet sheet, int... widths) {
        for (int index = 0; index < widths.length; index++) {
            sheet.setColumnWidth(index, Math.min(255, widths[index]) * 256);
        }
    }
}

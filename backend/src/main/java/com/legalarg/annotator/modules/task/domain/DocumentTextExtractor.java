package com.legalarg.annotator.modules.task.domain;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.xwpf.usermodel.IBodyElement;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableCell;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;

/**
 * 纯文本、Word（.docx）与 PDF 的文本抽取（004 BR-04）。
 * 只抽取正文文本；不保留上传原文件，也不做 OCR。结果统一换行为 LF。
 */
public final class DocumentTextExtractor {

    private static final List<String> SUPPORTED_TYPES = List.of("txt", "docx", "pdf");

    private DocumentTextExtractor() {
    }

    public static Extraction extract(byte[] bytes, String originalFileName) {
        if (bytes == null || bytes.length == 0) {
            throw new DocumentExtractionException("文书文件为空");
        }
        String fileName = baseName(originalFileName);
        String fileType = fileTypeOf(fileName);
        try {
            String fullText = switch (fileType) {
                case "txt" -> extractTxt(bytes);
                case "docx" -> extractDocx(bytes);
                case "pdf" -> extractPdf(bytes);
                default -> throw new DocumentExtractionException("不支持的文书文件类型");
            };
            return new Extraction(fileName, fileType, normalizeLineEndings(fullText));
        } catch (DocumentExtractionException exception) {
            throw exception;
        } catch (RuntimeException | IOException exception) {
            throw new DocumentExtractionException("文书文件无法解析", exception);
        }
    }

    public static String fileTypeOf(String fileName) {
        String lower = fileName == null ? "" : fileName.toLowerCase(java.util.Locale.ROOT);
        int dot = lower.lastIndexOf('.');
        String extension = dot < 0 ? "" : lower.substring(dot + 1);
        if (!SUPPORTED_TYPES.contains(extension)) {
            throw new DocumentExtractionException("仅支持 .txt、.docx、.pdf 文件");
        }
        return extension;
    }

    private static String baseName(String originalFileName) {
        if (originalFileName == null || originalFileName.isBlank()) {
            throw new DocumentExtractionException("缺少文件名");
        }
        String normalized = originalFileName.replace('\\', '/');
        int slash = normalized.lastIndexOf('/');
        String name = slash >= 0 ? normalized.substring(slash + 1) : normalized;
        if (name.isBlank()) {
            throw new DocumentExtractionException("缺少文件名");
        }
        return name;
    }

    private static String extractTxt(byte[] bytes) throws CharacterCodingException {
        var decoder = StandardCharsets.UTF_8.newDecoder()
                .onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT);
        String text = decoder.decode(ByteBuffer.wrap(bytes)).toString();
        if (text.startsWith("\uFEFF")) {
            return text.substring(1);
        }
        return text;
    }

    private static String extractDocx(byte[] bytes) throws IOException {
        try (XWPFDocument document = new XWPFDocument(new ByteArrayInputStream(bytes))) {
            StringBuilder text = new StringBuilder();
            for (IBodyElement element : document.getBodyElements()) {
                if (element instanceof XWPFParagraph paragraph) {
                    text.append(paragraph.getText()).append('\n');
                } else if (element instanceof XWPFTable table) {
                    appendTable(text, table);
                }
            }
            return text.toString();
        }
    }

    private static void appendTable(StringBuilder text, XWPFTable table) {
        for (XWPFTableRow row : table.getRows()) {
            for (int i = 0; i < row.getTableCells().size(); i++) {
                XWPFTableCell cell = row.getTableCells().get(i);
                if (i > 0) {
                    text.append('\t');
                }
                for (XWPFParagraph paragraph : cell.getParagraphs()) {
                    text.append(paragraph.getText());
                }
            }
            text.append('\n');
        }
    }

    private static String extractPdf(byte[] bytes) throws IOException {
        try (PDDocument document = PDDocument.load(bytes)) {
            if (document.isEncrypted()) {
                throw new DocumentExtractionException("PDF 已加密，无法抽取文本");
            }
            return new PDFTextStripper().getText(document);
        }
    }

    private static String normalizeLineEndings(String text) {
        if (text == null) {
            return "";
        }
        return text.replace("\r\n", "\n").replace('\r', '\n');
    }

    public record Extraction(String fileName, String fileType, String fullText) {
    }
}

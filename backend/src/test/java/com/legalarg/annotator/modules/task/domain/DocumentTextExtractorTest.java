package com.legalarg.annotator.modules.task.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class DocumentTextExtractorTest {

    @Test
    @DisplayName("AC-02 纯文本导入并去除 UTF-8 BOM")
    void extractsTxt() {
        byte[] bytes = ("\uFEFF被告应承担违约责任。\r\n第二段。").getBytes(StandardCharsets.UTF_8);

        DocumentTextExtractor.Extraction result = DocumentTextExtractor.extract(bytes, "案例.txt");

        assertEquals("txt", result.fileType());
        assertEquals("被告应承担违约责任。\n第二段。", result.fullText());
    }

    @Test
    @DisplayName("AC-02 Word（.docx）文本抽取")
    void extractsDocx() throws Exception {
        byte[] bytes;
        try (XWPFDocument document = new XWPFDocument();
                ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            document.createParagraph().createRun().setText("被告应承担违约责任。");
            document.write(output);
            bytes = output.toByteArray();
        }

        DocumentTextExtractor.Extraction result = DocumentTextExtractor.extract(bytes, "案例.docx");

        assertEquals("docx", result.fileType());
        assertTrue(result.fullText().contains("被告应承担违约责任。"));
    }

    @Test
    @DisplayName("AC-02 PDF 文本抽取")
    void extractsPdf() throws Exception {
        byte[] bytes;
        try (PDDocument document = new PDDocument();
                ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            PDPage page = new PDPage();
            document.addPage(page);
            try (PDPageContentStream content = new PDPageContentStream(document, page)) {
                content.beginText();
                content.setFont(PDType1Font.HELVETICA, 12);
                content.newLineAtOffset(72, 700);
                content.showText("The defendant breached the contract.");
                content.endText();
            }
            document.save(output);
            bytes = output.toByteArray();
        }

        DocumentTextExtractor.Extraction result = DocumentTextExtractor.extract(bytes, "case.pdf");

        assertEquals("pdf", result.fileType());
        assertTrue(result.fullText().contains("The defendant breached the contract."));
    }

    @Test
    @DisplayName("AC-02 不支持的文件类型被拒绝")
    void rejectsUnsupportedType() {
        assertThrows(DocumentExtractionException.class,
                () -> DocumentTextExtractor.extract("text".getBytes(StandardCharsets.UTF_8), "case.md"));
    }

    @Test
    @DisplayName("AC-02 损坏的 PDF 被拒绝")
    void rejectsDamagedPdf() {
        assertThrows(DocumentExtractionException.class,
                () -> DocumentTextExtractor.extract("not a pdf".getBytes(StandardCharsets.UTF_8), "case.pdf"));
    }

    @Test
    @DisplayName("AC-02 空文件被拒绝")
    void rejectsEmptyFile() {
        assertThrows(DocumentExtractionException.class,
                () -> DocumentTextExtractor.extract(new byte[0], "case.txt"));
    }
}

package com.legalarg.annotator.modules.task.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.task.dto.DocumentImportResponse;
import com.legalarg.annotator.modules.task.dto.ReasoningExtractionResponse;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;

class DocumentServiceTest {

    private static final CurrentUser USER =
            new CurrentUser("U00000000000000000000000001", "user01", "normal", List.of());
    private static final CurrentUser ADMIN =
            new CurrentUser("U00000000000000000000000099", "admin", "admin", List.of());

    private final DocumentService documentService = new DocumentService();

    @Test
    @DisplayName("AC-02 导入纯文本返回全文和字符数")
    void importsTextFile() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "案例.txt", "text/plain", "本院认为，被告违约。".getBytes(StandardCharsets.UTF_8));

        DocumentImportResponse response = documentService.importFile(file, USER);

        assertEquals("案例.txt", response.fileName());
        assertEquals("txt", response.fileType());
        assertEquals("本院认为，被告违约。", response.fullText());
        assertEquals(response.fullText().length(), response.charCount());
    }

    @Test
    @DisplayName("AC-02 不支持的文件类型返回 422")
    void rejectsUnsupportedType() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "案例.md", "text/markdown", "内容".getBytes(StandardCharsets.UTF_8));

        ApiException exception = assertThrows(ApiException.class, () -> documentService.importFile(file, USER));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
        assertEquals("VALIDATION_FAILED", exception.getCode());
    }

    @Test
    @DisplayName("AC-02 空文件返回 422")
    void rejectsEmptyFile() {
        MockMultipartFile file = new MockMultipartFile("file", "案例.txt", "text/plain", new byte[0]);

        ApiException exception = assertThrows(ApiException.class, () -> documentService.importFile(file, USER));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
    }

    @Test
    @DisplayName("BR-01 系统管理员不可导入文书")
    void rejectsAdmin() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "案例.txt", "text/plain", "内容".getBytes(StandardCharsets.UTF_8));

        ApiException exception = assertThrows(ApiException.class, () -> documentService.importFile(file, ADMIN));

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatus());
    }

    @Test
    @DisplayName("BR-01 未登录不可导入文书")
    void rejectsAnonymous() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "案例.txt", "text/plain", "内容".getBytes(StandardCharsets.UTF_8));

        ApiException exception = assertThrows(ApiException.class, () -> documentService.importFile(file, null));

        assertEquals(HttpStatus.UNAUTHORIZED, exception.getStatus());
    }

    @Test
    @DisplayName("AC-03 空白全文无法提取裁判理由")
    void rejectsBlankExtractionInput() {
        ApiException exception = assertThrows(ApiException.class,
                () -> documentService.extractReasoning("  ", USER));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
    }

    @Test
    @DisplayName("AC-03 普通文书提取返回范围与空 warning")
    void extractsOrdinaryReasoning() {
        String text = "本院认为，被告违约。\n\n判决如下：支付。";

        ReasoningExtractionResponse response = documentService.extractReasoning(text, USER);

        assertTrue(response.warnings().isEmpty());
        assertEquals("被告违约。", response.text());
        assertEquals(text.substring(response.start(), response.end()), response.text());
        assertTrue(response.text().contains("被告违约"));
    }
}

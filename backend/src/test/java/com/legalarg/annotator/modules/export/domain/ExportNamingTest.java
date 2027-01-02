package com.legalarg.annotator.modules.export.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.legalarg.annotator.common.api.ApiException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class ExportNamingTest {

    @Test
    @DisplayName("012 BR-04 仅支持五种格式，扩展到最终产物名")
    void formatsAndExtensions() {
        assertEquals("XLSX", ExportNaming.normalizeFormat("xlsx"));
        assertEquals("结果.xlsx", ExportNaming.finalFileName("XLSX", "结果", "任务", 0));
        assertEquals("结果.json", ExportNaming.finalFileName("JSON", "结果", "任务", 0));
        assertEquals("结果.png", ExportNaming.finalFileName("PNG", "结果", "任务", 1));
        assertEquals("结果.zip", ExportNaming.finalFileName("PNG", "结果", "任务", 2));
        assertEquals("结果.jpg", ExportNaming.finalFileName("JPG", "结果.jpeg", "任务", 1));
        assertEquals("结果.xlsx", ExportNaming.finalFileName("XLSX", "结果.xlsx", "任务", 0));
        assertEquals("任务名.json", ExportNaming.finalFileName("JSON", null, "任务名", 0));
        assertThrows(ApiException.class, () -> ExportNaming.normalizeFormat("XML"));
        assertThrows(ApiException.class, () -> ExportNaming.normalizeFormat("CSV"));
    }

    @Test
    @DisplayName("012 AC-07 非法文件名拒绝，路径字符/控制字符不得进入存储名")
    void rejectsUnsafeNames() {
        ApiException exception = assertThrows(
                ApiException.class, () -> ExportNaming.finalFileName("XLSX", "../秘密", "任务", 0));
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
        assertEquals("VALIDATION_FAILED", exception.getCode());
        assertThrows(ApiException.class, () -> ExportNaming.finalFileName("XLSX", "a/b", "任务", 0));
        assertThrows(ApiException.class, () -> ExportNaming.finalFileName("XLSX", "a:b", "任务", 0));

        assertEquals("a.png", ExportNaming.sanitizeUploadedName("C:\\tmp\\a.png"));
        assertEquals("图 1.svg", ExportNaming.sanitizeUploadedName("图 1.svg"));
        assertEquals("diagram", ExportNaming.sanitizeUploadedName(".."));
        assertEquals("annotation-result", ExportNaming.defaultBase(".."));
    }
}

package com.legalarg.annotator.modules.export.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.legalarg.annotator.modules.export.dto.TaskResultView;
import com.legalarg.annotator.modules.export.entity.DiagramAsset;
import com.legalarg.annotator.modules.export.entity.DiagramUpload;
import com.legalarg.annotator.modules.export.entity.ExportRecord;
import com.legalarg.annotator.modules.export.repository.DiagramAssetRepository;
import com.legalarg.annotator.modules.export.repository.DiagramUploadRepository;
import com.legalarg.annotator.modules.export.repository.ExportRecordRepository;
import com.legalarg.annotator.modules.user.application.UserQueryService;
import com.legalarg.annotator.modules.user.dto.AssignableUser;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class ExportWorkerTest {

    private final ExportRecordRepository recordRepository = mock(ExportRecordRepository.class);
    private final DiagramUploadRepository uploadRepository = mock(DiagramUploadRepository.class);
    private final DiagramAssetRepository assetRepository = mock(DiagramAssetRepository.class);
    private final ResultViewBuilder resultViewBuilder = mock(ResultViewBuilder.class);
    private final ExportContentBuilder contentBuilder = mock(ExportContentBuilder.class);
    private final ExportStorage storage = mock(ExportStorage.class);
    private final UserQueryService userQueryService = mock(UserQueryService.class);
    private final ExportWorker worker = new ExportWorker(
            recordRepository,
            uploadRepository,
            assetRepository,
            resultViewBuilder,
            contentBuilder,
            storage,
            userQueryService);

    @Test
    @DisplayName("012 数据导出成功更新进度并保存产物元数据")
    void dataExportCompletesAndPersistsArtifact() {
        ExportRecord record = pending("JSON", null, "result.json");
        TaskResultView result = new TaskResultView(
                "T1", "测试任务", "completed", "2027-01-01T10:00:00", null, List.of());
        byte[] content = "{\"ok\":true}".getBytes(StandardCharsets.UTF_8);
        when(recordRepository.selectById("E1")).thenReturn(record);
        when(resultViewBuilder.build("T1")).thenReturn(result);
        when(userQueryService.findNormalUsersByIds(anyList()))
                .thenReturn(Map.<String, AssignableUser>of());
        when(contentBuilder.buildData(eq("JSON"), eq(result), eq("U1"), any())).thenReturn(content);
        when(storage.writeArtifact("E1", "result.json", content))
                .thenReturn("exports/artifacts/E1/result.json");

        worker.process("E1");

        assertEquals("completed", record.getStatus());
        assertEquals(100, record.getProgress().intValue());
        assertEquals("exports/artifacts/E1/result.json", record.getArtifactPath());
        assertEquals((long) content.length, record.getArtifactSize().longValue());
        assertEquals(ExportContentBuilder.artifactMime("JSON", 0), record.getArtifactMime());
        assertNotNull(record.getStartedAt());
        assertNotNull(record.getCompletedAt());
        assertNull(record.getFailureReason());
        verify(storage, never()).deleteUploadDirectory(anyString());
    }

    @Test
    @DisplayName("012 图片导出打包成功后清理一次性上传目录")
    void imageExportCompletesAndDeletesUploadDirectory() {
        ExportRecord record = pending("PNG", "UP1", "diagram.png");
        DiagramUpload upload = new DiagramUpload();
        upload.setId("UP1");
        DiagramAsset asset = new DiagramAsset();
        asset.setId("A1");
        asset.setStoragePath("exports/uploads/UP1/A1");
        byte[] content = new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47};
        when(recordRepository.selectById("E1")).thenReturn(record);
        when(uploadRepository.selectById("UP1")).thenReturn(upload);
        when(assetRepository.selectList(any())).thenReturn(List.of(asset));
        when(contentBuilder.buildImageArtifact(eq("PNG"), anyList(), eq(storage))).thenReturn(content);
        when(storage.writeArtifact("E1", "diagram.png", content))
                .thenReturn("exports/artifacts/E1/diagram.png");

        worker.process("E1");

        assertEquals("completed", record.getStatus());
        assertEquals(100, record.getProgress().intValue());
        assertEquals(ExportContentBuilder.artifactMime("PNG", 1), record.getArtifactMime());
        assertNull(record.getFailureReason());
        verify(storage).deleteUploadDirectory("UP1");
    }

    @Test
    @DisplayName("012 导出失败只保存安全提示，不把异常路径暴露给用户")
    void failedExportStoresSafeFailureReason() {
        ExportRecord record = pending("JSON", null, "result.json");
        when(recordRepository.selectById("E1")).thenReturn(record);
        when(resultViewBuilder.build("T1")).thenThrow(new IllegalStateException("C:/secret/result.json"));

        worker.process("E1");

        assertEquals("failed", record.getStatus());
        assertEquals("导出生成失败，请重新发起导出", record.getFailureReason());
        assertTrue(record.getFailureReason().indexOf("secret") < 0);
        assertNull(record.getArtifactPath());
        verify(storage, never()).writeArtifact(anyString(), anyString(), any());
        verify(contentBuilder, never()).buildData(anyString(), any(), anyString(), any());
    }

    @Test
    @DisplayName("012 已终态导出记录不会被后台重复处理")
    void terminalRecordIsIgnored() {
        ExportRecord record = pending("JSON", null, "result.json");
        record.setStatus("completed");
        when(recordRepository.selectById("E1")).thenReturn(record);

        worker.process("E1");

        verify(recordRepository, never()).updateById(any(ExportRecord.class));
        verify(resultViewBuilder, never()).build(anyString());
        verify(storage, never()).writeArtifact(anyString(), anyString(), any());
    }

    private static ExportRecord pending(String format, String uploadId, String fileName) {
        ExportRecord record = new ExportRecord();
        record.setId("E1");
        record.setTaskId("T1");
        record.setRequestedBy("U1");
        record.setFormat(format);
        record.setStatus("pending");
        record.setFileName(fileName);
        record.setDiagramUploadId(uploadId);
        record.setProgress(0);
        return record;
    }
}

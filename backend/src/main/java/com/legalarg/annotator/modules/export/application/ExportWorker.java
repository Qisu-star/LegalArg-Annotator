package com.legalarg.annotator.modules.export.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.modules.export.domain.ExportNaming;
import com.legalarg.annotator.modules.export.dto.TaskResultView;
import com.legalarg.annotator.modules.export.entity.DiagramAsset;
import com.legalarg.annotator.modules.export.entity.DiagramUpload;
import com.legalarg.annotator.modules.export.entity.ExportRecord;
import com.legalarg.annotator.modules.export.repository.DiagramAssetRepository;
import com.legalarg.annotator.modules.export.repository.DiagramUploadRepository;
import com.legalarg.annotator.modules.export.repository.ExportRecordRepository;
import com.legalarg.annotator.modules.user.application.UserQueryService;
import com.legalarg.annotator.modules.user.dto.AssignableUser;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * 012 异步导出执行器。数据库事务只做短更新，文件生成在后台线程完成；失败仅保存安全提示，
 * 不向用户返回堆栈或服务器路径。
 */
@Component
public class ExportWorker {

    private static final Logger LOGGER = LoggerFactory.getLogger(ExportWorker.class);
    private static final String STATUS_PENDING = "pending";
    private static final String STATUS_RUNNING = "running";
    private static final String STATUS_COMPLETED = "completed";
    private static final String STATUS_FAILED = "failed";

    private final ExportRecordRepository recordRepository;
    private final DiagramUploadRepository uploadRepository;
    private final DiagramAssetRepository assetRepository;
    private final ResultViewBuilder resultViewBuilder;
    private final ExportContentBuilder contentBuilder;
    private final ExportStorage storage;
    private final UserQueryService userQueryService;

    public ExportWorker(
            ExportRecordRepository recordRepository,
            DiagramUploadRepository uploadRepository,
            DiagramAssetRepository assetRepository,
            ResultViewBuilder resultViewBuilder,
            ExportContentBuilder contentBuilder,
            ExportStorage storage,
            UserQueryService userQueryService) {
        this.recordRepository = recordRepository;
        this.uploadRepository = uploadRepository;
        this.assetRepository = assetRepository;
        this.resultViewBuilder = resultViewBuilder;
        this.contentBuilder = contentBuilder;
        this.storage = storage;
        this.userQueryService = userQueryService;
    }

    public void process(String exportId) {
        ExportRecord record = recordRepository.selectById(exportId);
        if (record == null || (!STATUS_PENDING.equals(record.getStatus())
                && !STATUS_RUNNING.equals(record.getStatus()))) {
            return;
        }
        try {
            LocalDateTime startedAt = LocalDateTime.now();
            record.setStatus(STATUS_RUNNING);
            record.setStartedAt(record.getStartedAt() == null ? startedAt : record.getStartedAt());
            record.setProgress(5);
            record.setUpdatedAt(startedAt);
            recordRepository.updateById(record);

            boolean image = ExportNaming.isImage(record.getFormat());
            List<DiagramAsset> assets = List.of();
            byte[] content;
            if (image) {
                DiagramUpload upload = uploadRepository.selectById(record.getDiagramUploadId());
                if (upload == null) {
                    throw new IllegalStateException("图示上传批次不存在");
                }
                assets = assetRepository.selectList(
                        Wrappers.<DiagramAsset>lambdaQuery()
                                .eq(DiagramAsset::getUploadId, upload.getId())
                                .orderByAsc(DiagramAsset::getSeq));
                content = contentBuilder.buildImageArtifact(record.getFormat(), assets, storage);
            } else {
                TaskResultView result = resultViewBuilder.build(record.getTaskId());
                String exporterName = displayName(record.getRequestedBy());
                content = contentBuilder.buildData(record.getFormat(), result, exporterName, startedAt);
            }
            record.setProgress(70);
            record.setUpdatedAt(LocalDateTime.now());
            recordRepository.updateById(record);

            String relativePath = storage.writeArtifact(exportId, record.getFileName(), content);
            LocalDateTime completedAt = LocalDateTime.now();
            record.setStatus(STATUS_COMPLETED);
            record.setProgress(100);
            record.setArtifactPath(relativePath);
            record.setArtifactMime(ExportContentBuilder.artifactMime(record.getFormat(), assets.size()));
            record.setArtifactSize((long) content.length);
            record.setFailureReason(null);
            record.setCompletedAt(completedAt);
            record.setUpdatedAt(completedAt);
            recordRepository.updateById(record);
            if (image && record.getDiagramUploadId() != null) {
                try {
                    storage.deleteUploadDirectory(record.getDiagramUploadId());
                } catch (RuntimeException exception) {
                    LOGGER.warn("清理已消费图示上传文件失败，exportId={}", exportId, exception);
                }
            }
        } catch (Exception exception) {
            String safeReason = safeFailureReason(exception);
            LOGGER.error("导出生成失败，exportId={}, reason={}", exportId, safeReason, exception);
            ExportRecord latest = recordRepository.selectById(exportId);
            if (latest != null) {
                LocalDateTime now = LocalDateTime.now();
                latest.setStatus(STATUS_FAILED);
                latest.setFailureReason(safeReason);
                latest.setCompletedAt(now);
                latest.setUpdatedAt(now);
                recordRepository.updateById(latest);
            }
        }
    }

    private String displayName(String userId) {
        Map<String, AssignableUser> users = userQueryService.findNormalUsersByIds(List.of(userId));
        AssignableUser user = users.get(userId);
        if (user == null) {
            return userId;
        }
        if (user.displayName() != null && !user.displayName().isBlank()) {
            return user.displayName();
        }
        return user.username() == null || user.username().isBlank() ? userId : user.username();
    }

    private static String safeFailureReason(Exception exception) {
        if (exception instanceof ApiException apiException
                && apiException.getMessage() != null
                && !apiException.getMessage().isBlank()) {
            return apiException.getMessage();
        }
        return "导出生成失败，请重新发起导出";
    }
}

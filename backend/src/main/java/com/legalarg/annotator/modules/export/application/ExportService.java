package com.legalarg.annotator.modules.export.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.github.f4b6a3.ulid.UlidCreator;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.idempotency.IdempotencyService;
import com.legalarg.annotator.common.idempotency.RequestIdempotency;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.export.domain.ExportNaming;
import com.legalarg.annotator.modules.export.dto.CreateExportRequest;
import com.legalarg.annotator.modules.export.dto.DiagramAssetUploadView;
import com.legalarg.annotator.modules.export.dto.DiagramAssetView;
import com.legalarg.annotator.modules.export.dto.ExportRecordView;
import com.legalarg.annotator.modules.export.dto.TaskResultView;
import com.legalarg.annotator.modules.export.entity.DiagramAsset;
import com.legalarg.annotator.modules.export.entity.DiagramUpload;
import com.legalarg.annotator.modules.export.entity.ExportRecord;
import com.legalarg.annotator.modules.export.repository.DiagramAssetRepository;
import com.legalarg.annotator.modules.export.repository.DiagramUploadRepository;
import com.legalarg.annotator.modules.export.repository.ExportRecordRepository;
import com.legalarg.annotator.modules.guide.application.GuideService;
import com.legalarg.annotator.modules.guide.dto.GuideDetail;
import com.legalarg.annotator.modules.task.dto.TaskParticipation;
import com.legalarg.annotator.modules.user.application.UserQueryService;
import com.legalarg.annotator.modules.user.dto.AssignableUser;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/**
 * 012 任务结果、异步导出与图示资产上传。
 *
 * <p>结果与导出只读最终 confirmed relation 快照；管理员与非参与者不能访问。创建导出时
 * requestId 按 D-03 幂等，状态先 pending 后由后台执行器推进为 running/completed/failed；
 * 图片导出只使用前端上传的 PNG/JPG/SVG 资产，服务端不重绘。</p>
 */
@Service
public class ExportService {

    private static final Logger LOGGER = LoggerFactory.getLogger(ExportService.class);
    private static final int MAX_DIAGRAM_FILES = 100;
    private static final long MAX_DIAGRAM_FILE_BYTES = 20L * 1024 * 1024;
    private static final long MAX_DIAGRAM_TOTAL_BYTES = 60L * 1024 * 1024;
    private static final String STATUS_PENDING = "pending";
    private static final String STATUS_COMPLETED = "completed";
    private static final String STATUS_FAILED = "failed";

    private final ExportRecordRepository recordRepository;
    private final DiagramUploadRepository uploadRepository;
    private final DiagramAssetRepository assetRepository;
    private final ExportAccessGuard accessGuard;
    private final GuideService guideService;
    private final IdempotencyService idempotencyService;
    private final UserQueryService userQueryService;
    private final ExportStorage storage;
    private final ExportWorker exportWorker;
    private final ResultViewBuilder resultViewBuilder;
    private final TaskExecutor exportTaskExecutor;
    private TransactionTemplate cleanupTransaction;

    public ExportService(
            ExportRecordRepository recordRepository,
            DiagramUploadRepository uploadRepository,
            DiagramAssetRepository assetRepository,
            ExportAccessGuard accessGuard,
            GuideService guideService,
            IdempotencyService idempotencyService,
            UserQueryService userQueryService,
            ExportStorage storage,
            ExportWorker exportWorker,
            ResultViewBuilder resultViewBuilder,
            @Qualifier("exportTaskExecutor") TaskExecutor exportTaskExecutor) {
        this.recordRepository = recordRepository;
        this.uploadRepository = uploadRepository;
        this.assetRepository = assetRepository;
        this.accessGuard = accessGuard;
        this.guideService = guideService;
        this.idempotencyService = idempotencyService;
        this.userQueryService = userQueryService;
        this.storage = storage;
        this.exportWorker = exportWorker;
        this.resultViewBuilder = resultViewBuilder;
        this.exportTaskExecutor = exportTaskExecutor;
    }

    /**
     * 清理必须在独立事务中提交，避免当前请求因校验失败回滚时连同过期上传清理一起回滚。
     * 用 setter 注入保留服务构造器供既有单元测试直接构造。
     */
    @Autowired
    void configureCleanupTransaction(PlatformTransactionManager transactionManager) {
        TransactionTemplate template = new TransactionTemplate(transactionManager);
        template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.cleanupTransaction = template;
    }

    @Transactional(readOnly = true)
    public TaskResultView result(String taskId, CurrentUser currentUser) {
        accessGuard.requireCompletedParticipant(taskId, currentUser);
        return resultViewBuilder.build(taskId);
    }

    @Transactional(readOnly = true)
    public List<ExportRecordView> list(String taskId, CurrentUser currentUser) {
        accessGuard.requireParticipant(taskId, currentUser);
        List<ExportRecord> records = recordRepository.selectList(
                Wrappers.<ExportRecord>lambdaQuery()
                        .eq(ExportRecord::getTaskId, taskId)
                        .orderByDesc(ExportRecord::getCreatedAt)
                        .orderByDesc(ExportRecord::getId));
        Map<String, String> names = userNames(records.stream()
                .map(ExportRecord::getRequestedBy).collect(java.util.stream.Collectors.toSet()));
        return records.stream().map(record -> view(record, names)).toList();
    }

    @Transactional(readOnly = true)
    public ExportRecordView get(String exportId, CurrentUser currentUser) {
        ExportRecord record = requireRecord(exportId);
        accessGuard.requireParticipant(record.getTaskId(), currentUser);
        Map<String, String> names = userNames(Set.of(record.getRequestedBy()));
        return view(record, names);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ExportRecordView create(
            String taskId, CreateExportRequest request, CurrentUser currentUser) {
        TaskParticipation participation = accessGuard.requireCompletedParticipant(taskId, currentUser);
        if (request == null || request.hasUnknownFields()) {
            throw validation("导出请求包含未知字段");
        }
        String format = ExportNaming.normalizeFormat(request.getFormat());
        String requestId = requireRequestId(request.getRequestId());
        if (request.getFileName() != null && !request.getFileName().isBlank()) {
            ExportNaming.validateCustomBase(request.getFileName());
        }
        String operation = "012:export:" + taskId;
        LocalDateTime now = LocalDateTime.now();
        accessGuard.lockTask(taskId);
        Optional<RequestIdempotency> replay = idempotencyService.findUsable(
                currentUser.id(), operation, requestId, now);
        if (replay.isPresent()) {
            return idempotencyService.replay(replay.get(), ExportRecordView.class);
        }
        cleanupExpiredUploadsSafely(now);

        List<DiagramAsset> assets = List.of();
        DiagramUpload upload = null;
        if (ExportNaming.isImage(format)) {
            if (request.getDiagramUploadId() == null || request.getDiagramUploadId().isBlank()) {
                throw validation("图片导出必须携带 diagramUploadId");
            }
            upload = uploadRepository.selectById(request.getDiagramUploadId());
            if (upload == null || !taskId.equals(upload.getTaskId())
                    || !format.equals(upload.getFormat())
                    || !currentUser.id().equals(upload.getUploadedBy())
                    || upload.getConsumedAt() != null
                    || upload.getExpiresAt() == null
                    || !upload.getExpiresAt().isAfter(now)) {
                throw validation("diagramUploadId 不属于当前任务/格式/参与者、已过期或已被使用");
            }
            assets = assetRepository.selectList(
                    Wrappers.<DiagramAsset>lambdaQuery()
                            .eq(DiagramAsset::getUploadId, upload.getId())
                            .orderByAsc(DiagramAsset::getSeq));
            if (assets.isEmpty()) {
                throw validation("图示上传批次没有可用文件");
            }
        }
        String fileName = ExportNaming.finalFileName(
                format, request.getFileName(), participation.name(), assets.size());
        GuideDetail guide = participation.guideId() == null
                ? null : guideService.getGuide(participation.guideId());
        LocalDateTime createdAt = LocalDateTime.now();
        ExportRecord record = new ExportRecord();
        record.setId(newId());
        record.setTaskId(taskId);
        record.setRequestedBy(currentUser.id());
        record.setFormat(format);
        record.setStatus(STATUS_PENDING);
        record.setProgress(0);
        record.setFileName(fileName);
        record.setGuideId(participation.guideId());
        record.setGuideVersion(guide == null ? null : guide.version());
        record.setRequestId(requestId);
        record.setDiagramUploadId(upload == null ? null : upload.getId());
        record.setCreatedAt(createdAt);
        record.setUpdatedAt(createdAt);
        recordRepository.insert(record);
        if (upload != null) {
            int consumed = uploadRepository.update(
                    null,
                    Wrappers.<DiagramUpload>lambdaUpdate()
                            .eq(DiagramUpload::getId, upload.getId())
                            .eq(DiagramUpload::getTaskId, taskId)
                            .eq(DiagramUpload::getFormat, format)
                            .eq(DiagramUpload::getUploadedBy, currentUser.id())
                            .isNull(DiagramUpload::getConsumedAt)
                            .gt(DiagramUpload::getExpiresAt, now)
                            .set(DiagramUpload::getConsumedAt, now)
                            .set(DiagramUpload::getConsumedExportId, record.getId()));
            if (consumed == 0) {
                throw validation("图示上传资产已被使用或已过期");
            }
        }
        Map<String, String> names = userNames(Set.of(record.getRequestedBy()));
        ExportRecordView response = view(record, names);
        idempotencyService.save(currentUser.id(), operation, requestId, response, createdAt);
        scheduleWorker(record.getId());
        return response;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public DiagramAssetUploadView uploadDiagramAssets(
            String taskId, String formatValue, List<MultipartFile> files, CurrentUser currentUser) {
        accessGuard.requireCompletedParticipant(taskId, currentUser);
        String format = ExportNaming.normalizeFormat(formatValue);
        if (!ExportNaming.isImage(format)) {
            throw validation("图示上传只支持 PNG、JPG、SVG");
        }
        if (files == null || files.isEmpty() || files.size() > MAX_DIAGRAM_FILES) {
            throw validation("图示文件数量必须为 1 到 100 个");
        }
        LocalDateTime now = LocalDateTime.now();
        cleanupExpiredUploadsSafely(now);
        List<PreparedAsset> prepared = new ArrayList<>();
        long totalBytes = 0;
        for (MultipartFile file : files) {
            if (file == null || file.isEmpty()) {
                throw validation("图示文件不能为空");
            }
            if (file.getSize() > MAX_DIAGRAM_FILE_BYTES) {
                throw validation("单个图示文件不能超过 20MB");
            }
            totalBytes += file.getSize();
            if (totalBytes > MAX_DIAGRAM_TOTAL_BYTES) {
                throw validation("图示文件总大小不能超过 60MB");
            }
            byte[] bytes;
            try {
                bytes = file.getBytes();
            } catch (IOException exception) {
                throw validation("图示文件读取失败");
            }
            validateImageBytes(format, bytes);
            prepared.add(new PreparedAsset(
                    ExportNaming.sanitizeUploadedName(file.getOriginalFilename()),
                    ExportNaming.mimeType(format), bytes));
        }
        String uploadId = newId();
        DiagramUpload upload = new DiagramUpload();
        upload.setId(uploadId);
        upload.setTaskId(taskId);
        upload.setFormat(format);
        upload.setUploadedBy(currentUser.id());
        upload.setExpiresAt(now.plusMinutes(30));
        upload.setCreatedAt(now);
        uploadRepository.insert(upload);
        List<DiagramAssetView> assets = new ArrayList<>();
        int seq = 1;
        for (PreparedAsset item : prepared) {
            String assetId = newId();
            String relativePath = storage.writeUpload(uploadId, assetId, item.bytes());
            DiagramAsset asset = new DiagramAsset();
            asset.setId(assetId);
            asset.setUploadId(uploadId);
            asset.setFileName(item.fileName());
            asset.setMimeType(item.mimeType());
            asset.setByteSize((long) item.bytes().length);
            asset.setStoragePath(relativePath);
            asset.setSeq(seq++);
            asset.setCreatedAt(now);
            assetRepository.insert(asset);
            assets.add(new DiagramAssetView(
                    assetId, item.fileName(), item.mimeType(), item.bytes().length));
        }
        return new DiagramAssetUploadView(
                uploadId, taskId, format, assets, upload.getExpiresAt().toString());
    }

    @Transactional(readOnly = true)
    public ExportDownload download(String exportId, CurrentUser currentUser) {
        ExportRecord record = requireRecord(exportId);
        accessGuard.requireParticipant(record.getTaskId(), currentUser);
        if (STATUS_FAILED.equals(record.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "EXPORT_FAILED", "导出失败，请重新发起导出");
        }
        if (!STATUS_COMPLETED.equals(record.getStatus())
                || record.getArtifactPath() == null
                || !storage.exists(record.getArtifactPath())) {
            throw new ApiException(HttpStatus.CONFLICT, "EXPORT_NOT_READY", "导出尚未完成");
        }
        byte[] content = storage.read(record.getArtifactPath());
        return new ExportDownload(
                record.getFileName(),
                record.getArtifactMime() == null ? "application/octet-stream" : record.getArtifactMime(),
                content.length,
                content);
    }

    private void scheduleWorker(String exportId) {
        Runnable run = () -> exportWorker.process(exportId);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    try {
                        exportTaskExecutor.execute(run);
                    } catch (RuntimeException exception) {
                        LOGGER.error("导出任务提交后台执行器失败，exportId={}", exportId, exception);
                    }
                }
            });
        } else {
            try {
                exportTaskExecutor.execute(run);
            } catch (RuntimeException exception) {
                LOGGER.error("导出任务提交后台执行器失败，exportId={}", exportId, exception);
            }
        }
    }

    private ExportRecordView view(ExportRecord record, Map<String, String> names) {
        return new ExportRecordView(
                record.getId(),
                record.getTaskId(),
                record.getFormat(),
                record.getStatus(),
                record.getProgress() == null ? 0 : record.getProgress(),
                record.getFileName(),
                record.getGuideVersion(),
                record.getRequestedBy(),
                names.getOrDefault(record.getRequestedBy(), record.getRequestedBy()),
                time(record.getCreatedAt()),
                time(record.getStartedAt()),
                time(record.getCompletedAt()),
                record.getFailureReason(),
                STATUS_COMPLETED.equals(record.getStatus())
                        && record.getArtifactPath() != null
                        && storage.exists(record.getArtifactPath()));
    }

    private ExportRecord requireRecord(String exportId) {
        ExportRecord record = recordRepository.selectById(exportId);
        if (record == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "导出记录不存在");
        }
        return record;
    }

    private Map<String, String> userNames(Set<String> userIds) {
        Map<String, AssignableUser> users = userIds.isEmpty()
                ? Map.of() : userQueryService.findNormalUsersByIds(userIds);
        Map<String, String> names = new HashMap<>();
        for (String id : userIds) {
            AssignableUser user = users.get(id);
            if (user == null) {
                names.put(id, id);
            } else if (user.displayName() != null && !user.displayName().isBlank()) {
                names.put(id, user.displayName());
            } else if (user.username() != null && !user.username().isBlank()) {
                names.put(id, user.username());
            } else {
                names.put(id, id);
            }
        }
        return names;
    }

    private void cleanupExpiredUploadsSafely(LocalDateTime now) {
        Runnable cleanup = () -> {
            List<DiagramUpload> expired = uploadRepository.selectList(
                    Wrappers.<DiagramUpload>lambdaQuery()
                            .lt(DiagramUpload::getExpiresAt, now)
                            .isNull(DiagramUpload::getConsumedAt));
            for (DiagramUpload upload : expired) {
                try {
                    storage.deleteUploadDirectory(upload.getId());
                    uploadRepository.deleteById(upload.getId());
                } catch (RuntimeException exception) {
                    LOGGER.warn("清理过期图示上传失败，uploadId={}", upload.getId(), exception);
                }
            }
        };
        try {
            if (cleanupTransaction == null) {
                cleanup.run();
            } else {
                cleanupTransaction.executeWithoutResult(status -> cleanup.run());
            }
        } catch (RuntimeException exception) {
            LOGGER.warn("清理过期图示上传批次失败", exception);
        }
    }

    private void validateImageBytes(String format, byte[] bytes) {
        if (ExportNaming.PNG.equals(format)) {
            byte[] signature = {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
            if (bytes.length < signature.length) {
                throw validation("PNG 文件内容非法");
            }
            for (int index = 0; index < signature.length; index++) {
                if (bytes[index] != signature[index]) {
                    throw validation("PNG 文件内容非法");
                }
            }
            return;
        }
        if (ExportNaming.JPG.equals(format)) {
            if (bytes.length < 3 || bytes[0] != (byte) 0xFF || bytes[1] != (byte) 0xD8
                    || bytes[2] != (byte) 0xFF) {
                throw validation("JPG 文件内容非法");
            }
            return;
        }
        if (ExportNaming.SVG.equals(format)) {
            try {
                DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
                factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
                factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
                factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
                factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
                factory.setXIncludeAware(false);
                factory.setExpandEntityReferences(false);
                org.w3c.dom.Document document = factory.newDocumentBuilder()
                        .parse(new ByteArrayInputStream(bytes));
                String rootName = document.getDocumentElement().getNodeName();
                if (rootName == null || !rootName.toLowerCase(java.util.Locale.ROOT).endsWith("svg")) {
                    throw validation("SVG 根元素非法");
                }
            } catch (ApiException exception) {
                throw exception;
            } catch (Exception exception) {
                throw validation("SVG 文件内容非法");
            }
            return;
        }
        throw validation("图示格式非法");
    }

    private static String requireRequestId(String requestId) {
        if (requestId == null || requestId.isBlank() || requestId.length() > 128) {
            throw validation("requestId 必须为 1 到 128 个字符");
        }
        return requestId;
    }

    private static ApiException validation(String message) {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", message);
    }

    private static String newId() {
        return UlidCreator.getUlid().toString().toUpperCase();
    }

    private static String time(LocalDateTime value) {
        return value == null ? null : value.toString();
    }

    private record PreparedAsset(String fileName, String mimeType, byte[] bytes) {
    }
}

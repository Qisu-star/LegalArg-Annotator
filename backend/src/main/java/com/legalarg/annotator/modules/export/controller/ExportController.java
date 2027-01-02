package com.legalarg.annotator.modules.export.controller;

import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.export.application.ExportDownload;
import com.legalarg.annotator.modules.export.application.ExportService;
import com.legalarg.annotator.modules.export.dto.CreateExportRequest;
import com.legalarg.annotator.modules.export.dto.DiagramAssetUploadView;
import com.legalarg.annotator.modules.export.dto.ExportRecordView;
import com.legalarg.annotator.modules.export.dto.TaskResultView;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * 012 结果、导出记录、异步导出与图示资产上传接口。
 */
@RestController
public class ExportController {

    private final ExportService exportService;

    public ExportController(ExportService exportService) {
        this.exportService = exportService;
    }

    @GetMapping("/tasks/{taskId}/result")
    public TaskResultView result(
            @PathVariable String taskId,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return exportService.result(taskId, currentUser);
    }

    @GetMapping("/tasks/{taskId}/exports")
    public List<ExportRecordView> list(
            @PathVariable String taskId,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return exportService.list(taskId, currentUser);
    }

    @PostMapping("/tasks/{taskId}/exports")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ExportRecordView create(
            @PathVariable String taskId,
            @RequestBody CreateExportRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return exportService.create(taskId, request, currentUser);
    }

    @GetMapping("/exports/{exportId}")
    public ExportRecordView get(
            @PathVariable String exportId,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return exportService.get(exportId, currentUser);
    }

    @GetMapping("/exports/{exportId}/download")
    public ResponseEntity<byte[]> download(
            @PathVariable String exportId,
            @AuthenticationPrincipal CurrentUser currentUser) {
        ExportDownload download = exportService.download(exportId, currentUser);
        ContentDisposition disposition = ContentDisposition.attachment()
                .filename(download.fileName(), StandardCharsets.UTF_8)
                .build();
        MediaType mediaType;
        try {
            mediaType = MediaType.parseMediaType(download.mimeType());
        } catch (RuntimeException exception) {
            mediaType = MediaType.APPLICATION_OCTET_STREAM;
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .contentType(mediaType)
                .contentLength(download.byteSize())
                .body(download.content());
    }

    @PostMapping(value = "/tasks/{taskId}/exports/diagram-assets",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public DiagramAssetUploadView uploadDiagramAssets(
            @PathVariable String taskId,
            @RequestParam(value = "format", required = false) String format,
            @RequestPart(value = "files", required = false) List<MultipartFile> files,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return exportService.uploadDiagramAssets(taskId, format, files, currentUser);
    }
}

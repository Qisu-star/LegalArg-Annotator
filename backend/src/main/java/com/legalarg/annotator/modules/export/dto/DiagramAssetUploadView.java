package com.legalarg.annotator.modules.export.dto;

import java.util.List;

/**
 * 012 上传前端渲染图示后的批次响应。
 */
public record DiagramAssetUploadView(
        String uploadId,
        String taskId,
        String format,
        List<DiagramAssetView> assets,
        String expiresAt) {
}

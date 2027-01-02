package com.legalarg.annotator.modules.export.dto;

/**
 * 已上传图示资产元数据。
 */
public record DiagramAssetView(
        String assetId,
        String fileName,
        String mimeType,
        long byteSize) {
}

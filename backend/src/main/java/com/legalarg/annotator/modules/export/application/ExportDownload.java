package com.legalarg.annotator.modules.export.application;

/**
 * 下载内容；控制器设置 Content-Disposition 与媒体类型。
 */
public record ExportDownload(
        String fileName,
        String mimeType,
        long byteSize,
        byte[] content) {
}

package com.legalarg.annotator.common.annotation;

import java.time.LocalDateTime;

/**
 * 裁定模块读取的标注员当前有效提交（跨模块端口 DTO）。contentJson 为阶段内容 JSON。
 */
public record SubmittedAnnotationView(
        String versionId,
        String authorId,
        LocalDateTime submittedAt,
        String contentJson) {
}

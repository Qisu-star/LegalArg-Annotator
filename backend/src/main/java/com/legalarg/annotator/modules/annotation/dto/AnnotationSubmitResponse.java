package com.legalarg.annotator.modules.annotation.dto;

/**
 * 提交成功响应（006 BR-07）：版本标识、阶段状态与提交时间；幂等重放返回同一结果。
 */
public record AnnotationSubmitResponse(
        String versionId,
        String stageStatus,
        String submittedAt) {
}

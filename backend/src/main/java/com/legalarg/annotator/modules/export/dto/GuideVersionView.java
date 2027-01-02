package com.legalarg.annotator.modules.export.dto;

/**
 * 结果中随带的任务指南版本信息。
 */
public record GuideVersionView(
        String id,
        String name,
        String version) {
}

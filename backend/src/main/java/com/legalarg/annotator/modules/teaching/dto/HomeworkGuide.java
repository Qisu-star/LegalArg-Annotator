package com.legalarg.annotator.modules.teaching.dto;

/**
 * 作业关联指南的快照摘要（名称/版本在发布时固定）。
 */
public record HomeworkGuide(String id, String name, String version) {
}

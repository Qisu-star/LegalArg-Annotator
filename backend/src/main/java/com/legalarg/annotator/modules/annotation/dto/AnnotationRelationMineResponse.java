package com.legalarg.annotator.modules.annotation.dto;

import com.legalarg.annotator.common.annotation.StageElement;
import java.util.List;

/**
 * 关系阶段工作台读取响应（009）：统一要素及其标签只读，draft/currentVersion 保存关系与布局。
 */
public record AnnotationRelationMineResponse(
        String taskId,
        String docId,
        String stage,
        String stageStatus,
        boolean locked,
        boolean writable,
        WorkbenchDocument document,
        List<StageElement> elements,
        RelationDraftView draft,
        AnnotationRelationVersion currentVersion) {
}

package com.legalarg.annotator.modules.annotation.dto;

import com.legalarg.annotator.common.annotation.StageElement;
import java.util.List;

/**
 * 要素阶段工作台读取响应（008）：统一要素基础为只读，draft/currentVersion 只含标签分配。
 */
public record AnnotationElementMineResponse(
        String taskId,
        String docId,
        String stage,
        String stageStatus,
        boolean locked,
        boolean writable,
        WorkbenchDocument document,
        List<StageElement> elements,
        ElementDraftView draft,
        AnnotationElementVersion currentVersion) {
}

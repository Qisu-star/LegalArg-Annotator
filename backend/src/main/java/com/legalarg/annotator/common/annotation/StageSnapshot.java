package com.legalarg.annotator.common.annotation;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;

/**
 * 阶段裁定确认后的统一快照（跨模块读取模型）。
 *
 * <p>切割确认只有 cuttingUnits；要素确认含 cuttingUnits + elements；关系确认含三阶段全部数据。</p>
 */
public record StageSnapshot(
        String stage,
        List<StageCuttingUnit> cuttingUnits,
        List<StageElement> elements,
        List<AnnotationRelation> relations,
        JsonNode layout) {

    public StageSnapshot {
        cuttingUnits = cuttingUnits == null ? List.of() : List.copyOf(cuttingUnits);
        elements = elements == null ? List.of() : List.copyOf(elements);
        relations = relations == null ? List.of() : List.copyOf(relations);
    }
}

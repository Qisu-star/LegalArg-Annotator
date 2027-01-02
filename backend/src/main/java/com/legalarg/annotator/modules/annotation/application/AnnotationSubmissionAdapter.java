package com.legalarg.annotator.modules.annotation.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalarg.annotator.common.annotation.AnnotationRelation;
import com.legalarg.annotator.common.annotation.AnnotationRelationOperand;
import com.legalarg.annotator.common.annotation.AnnotationVersionAdoption;
import com.legalarg.annotator.common.annotation.ElementAssignment;
import com.legalarg.annotator.common.annotation.StageCuttingUnit;
import com.legalarg.annotator.common.annotation.SubmittedAnnotationQuery;
import com.legalarg.annotator.common.annotation.SubmittedAnnotationView;
import com.legalarg.annotator.common.annotation.SubmittedCuttingContent;
import com.legalarg.annotator.common.annotation.SubmittedElementContent;
import com.legalarg.annotator.common.annotation.SubmittedRelationContent;
import com.legalarg.annotator.modules.annotation.entity.AnnotationSlot;
import com.legalarg.annotator.modules.annotation.entity.AnnotationVersion;
import com.legalarg.annotator.modules.annotation.entity.CuttingUnit;
import com.legalarg.annotator.modules.annotation.entity.CuttingVersion;
import com.legalarg.annotator.modules.annotation.entity.Element;
import com.legalarg.annotator.modules.annotation.entity.Relation;
import com.legalarg.annotator.modules.annotation.repository.AnnotationSlotRepository;
import com.legalarg.annotator.modules.annotation.repository.AnnotationVersionRepository;
import com.legalarg.annotator.modules.annotation.repository.CuttingUnitRepository;
import com.legalarg.annotator.modules.annotation.repository.CuttingVersionRepository;
import com.legalarg.annotator.modules.annotation.repository.ElementRepository;
import com.legalarg.annotator.modules.annotation.repository.RelationRepository;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Service;

/**
 * 标注模块对裁定模块的只读/版本状态端口实现。
 *
 * <p>只暴露当前有效提交；不暴露草稿、历史版本、其他阶段或 Repository。读取与状态更新
 * 通过本模块仓储完成，避免 adjudication 直接访问 annotation 表。</p>
 */
@Service
public class AnnotationSubmissionAdapter implements SubmittedAnnotationQuery, AnnotationVersionAdoption {

    private static final String STAGE_CUTTING = "cutting";
    private static final String STAGE_ELEMENT = "element";
    private static final String STAGE_RELATION = "relation";

    private final AnnotationSlotRepository slotRepository;
    private final CuttingVersionRepository cuttingVersionRepository;
    private final CuttingUnitRepository cuttingUnitRepository;
    private final AnnotationVersionRepository annotationVersionRepository;
    private final ElementRepository elementRepository;
    private final RelationRepository relationRepository;
    private final ObjectMapper objectMapper;

    public AnnotationSubmissionAdapter(
            AnnotationSlotRepository slotRepository,
            CuttingVersionRepository cuttingVersionRepository,
            CuttingUnitRepository cuttingUnitRepository,
            AnnotationVersionRepository annotationVersionRepository,
            ElementRepository elementRepository,
            RelationRepository relationRepository,
            ObjectMapper objectMapper) {
        this.slotRepository = slotRepository;
        this.cuttingVersionRepository = cuttingVersionRepository;
        this.cuttingUnitRepository = cuttingUnitRepository;
        this.annotationVersionRepository = annotationVersionRepository;
        this.elementRepository = elementRepository;
        this.relationRepository = relationRepository;
        this.objectMapper = objectMapper;
    }

    @Override
    public List<SubmittedAnnotationView> findCurrentSubmissions(
            String taskId, String docId, String stage) {
        List<AnnotationSlot> slots = slotRepository.selectList(
                Wrappers.<AnnotationSlot>lambdaQuery()
                        .eq(AnnotationSlot::getTaskId, taskId)
                        .eq(AnnotationSlot::getDocId, docId)
                        .eq(AnnotationSlot::getStage, stage));
        List<SubmittedAnnotationView> result = new ArrayList<>();
        for (AnnotationSlot slot : slots) {
            if (slot.getLatestVersionId() == null) {
                continue;
            }
            SubmissionData data = load(slot.getLatestVersionId(), stage);
            result.add(new SubmittedAnnotationView(
                    slot.getLatestVersionId(), slot.getAuthorId(), data.submittedAt(), data.contentJson()));
        }
        result.sort(Comparator.comparing(SubmittedAnnotationView::submittedAt)
                .thenComparing(SubmittedAnnotationView::versionId));
        return result;
    }

    @Override
    public void markAdjudicated(
            String taskId, String docId, String stage, Set<String> adoptedVersionIds) {
        List<AnnotationSlot> slots = slotRepository.selectList(
                Wrappers.<AnnotationSlot>lambdaQuery()
                        .eq(AnnotationSlot::getTaskId, taskId)
                        .eq(AnnotationSlot::getDocId, docId)
                        .eq(AnnotationSlot::getStage, stage));
        for (AnnotationSlot slot : slots) {
            if (slot.getLatestVersionId() == null) {
                continue;
            }
            String status = adoptedVersionIds != null && adoptedVersionIds.contains(slot.getLatestVersionId())
                    ? "adopted" : "rejected";
            if (STAGE_CUTTING.equals(stage)) {
                CuttingVersion version = cuttingVersionRepository.selectById(slot.getLatestVersionId());
                if (version != null) {
                    version.setStatus(status);
                    cuttingVersionRepository.updateById(version);
                }
            } else {
                AnnotationVersion version = annotationVersionRepository.selectById(slot.getLatestVersionId());
                if (version != null) {
                    version.setStatus(status);
                    annotationVersionRepository.updateById(version);
                }
            }
        }
    }

    private SubmissionData load(String versionId, String stage) {
        return switch (stage) {
            case STAGE_CUTTING -> loadCutting(versionId);
            case STAGE_ELEMENT -> loadElement(versionId);
            case STAGE_RELATION -> loadRelation(versionId);
            default -> throw new IllegalStateException("未知标注阶段：" + stage);
        };
    }

    private SubmissionData loadCutting(String versionId) {
        CuttingVersion version = cuttingVersionRepository.selectById(versionId);
        if (version == null) {
            throw new IllegalStateException("切割版本不存在：" + versionId);
        }
        List<StageCuttingUnit> units = cuttingUnitRepository.selectList(
                        Wrappers.<CuttingUnit>lambdaQuery()
                                .eq(CuttingUnit::getVersionId, versionId)
                                .orderByAsc(CuttingUnit::getSeq))
                .stream()
                .map(unit -> new StageCuttingUnit(
                        unit.getId(), unit.getSeq() == null ? 0 : unit.getSeq(),
                        unit.getStart() == null ? 0 : unit.getStart(),
                        unit.getEnd() == null ? 0 : unit.getEnd()))
                .toList();
        return new SubmissionData(version.getCreatedAt(), writeJson(new SubmittedCuttingContent(units)));
    }

    private SubmissionData loadElement(String versionId) {
        AnnotationVersion version = annotationVersionRepository.selectById(versionId);
        if (version == null) {
            throw new IllegalStateException("要素版本不存在：" + versionId);
        }
        List<ElementAssignment> elements = elementRepository.selectList(
                        Wrappers.<Element>lambdaQuery().eq(Element::getVersionId, versionId))
                .stream()
                .map(element -> new ElementAssignment(
                        element.getElementKey(), element.getPrimaryLabel(), element.getSubType()))
                .toList();
        return new SubmissionData(version.getCreatedAt(), writeJson(new SubmittedElementContent(elements)));
    }

    private SubmissionData loadRelation(String versionId) {
        AnnotationVersion version = annotationVersionRepository.selectById(versionId);
        if (version == null) {
            throw new IllegalStateException("关系版本不存在：" + versionId);
        }
        List<AnnotationRelation> relations = relationRepository.selectList(
                        Wrappers.<Relation>lambdaQuery()
                                .eq(Relation::getVersionId, versionId)
                                .orderByAsc(Relation::getSeq))
                .stream()
                .map(row -> new AnnotationRelation(
                        row.getRelationKey(), row.getKind(), readOperands(row.getOperandsJson())))
                .toList();
        return new SubmissionData(version.getCreatedAt(),
                writeJson(new SubmittedRelationContent(relations, parseLayout(version.getLayoutJson()))));
    }

    private List<AnnotationRelationOperand> readOperands(String json) {
        try {
            return objectMapper.readValue(
                    json == null || json.isBlank() ? "[]" : json,
                    new TypeReference<List<AnnotationRelationOperand>>() {
                    });
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("关系操作数无法解析", exception);
        }
    }

    private JsonNode parseLayout(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readTree(json);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("关系布局无法解析", exception);
        }
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("提交内容无法序列化", exception);
        }
    }

    private record SubmissionData(LocalDateTime submittedAt, String contentJson) {
    }
}

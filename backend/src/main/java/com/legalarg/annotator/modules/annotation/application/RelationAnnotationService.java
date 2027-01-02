package com.legalarg.annotator.modules.annotation.application;

import static com.legalarg.annotator.modules.annotation.application.AnnotationStageSupport.newId;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalarg.annotator.common.annotation.AnnotationRelation;
import com.legalarg.annotator.common.annotation.AnnotationRelationOperand;
import com.legalarg.annotator.common.annotation.AnnotationRelationRules;
import com.legalarg.annotator.common.annotation.AnnotationRuleException;
import com.legalarg.annotator.common.annotation.StageElement;
import com.legalarg.annotator.common.annotation.StageSnapshot;
import com.legalarg.annotator.common.annotation.SubmittedRelationContent;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.idempotency.RequestIdempotency;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.annotation.dto.AnnotationRelationMineResponse;
import com.legalarg.annotator.modules.annotation.dto.AnnotationRelationVersion;
import com.legalarg.annotator.modules.annotation.dto.AnnotationSubmitResponse;
import com.legalarg.annotator.modules.annotation.dto.RelationDraftRequest;
import com.legalarg.annotator.modules.annotation.dto.RelationDraftView;
import com.legalarg.annotator.modules.annotation.dto.RelationOperandRequest;
import com.legalarg.annotator.modules.annotation.dto.RelationRequest;
import com.legalarg.annotator.modules.annotation.dto.RelationSubmitRequest;
import com.legalarg.annotator.modules.annotation.dto.WorkbenchDocument;
import com.legalarg.annotator.modules.annotation.entity.AnnotationSlot;
import com.legalarg.annotator.modules.annotation.entity.AnnotationVersion;
import com.legalarg.annotator.modules.annotation.entity.Relation;
import com.legalarg.annotator.modules.annotation.repository.AnnotationSlotRepository;
import com.legalarg.annotator.modules.annotation.repository.AnnotationVersionRepository;
import com.legalarg.annotator.modules.annotation.repository.RelationRepository;
import com.legalarg.annotator.modules.task.application.TaskStageGateway;
import com.legalarg.annotator.modules.task.dto.TaskStageAccess;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 009 关系阶段工作台后端：在已确认统一要素快照上用操作数建立 S/A/J/M/I 关系与布局。
 */
@Service
public class RelationAnnotationService {

    private static final String STAGE = "relation";
    private static final String PREVIOUS_STAGE = "element";
    private static final String STATUS_COMPLETED = "completed";
    private static final String VERSION_SUBMITTED = "submitted";

    private final TaskStageGateway taskStageGateway;
    private final AnnotationStageSupport support;
    private final AnnotationVersionRepository versionRepository;
    private final RelationRepository relationRepository;
    private final AnnotationSlotRepository slotRepository;
    private final ObjectMapper objectMapper;

    public RelationAnnotationService(
            TaskStageGateway taskStageGateway,
            AnnotationStageSupport support,
            AnnotationVersionRepository versionRepository,
            RelationRepository relationRepository,
            AnnotationSlotRepository slotRepository,
            ObjectMapper objectMapper) {
        this.taskStageGateway = taskStageGateway;
        this.support = support;
        this.versionRepository = versionRepository;
        this.relationRepository = relationRepository;
        this.slotRepository = slotRepository;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public AnnotationRelationMineResponse getMyState(
            String taskId, String docId, String stage, CurrentUser currentUser) {
        support.requireOrdinaryCaller(currentUser);
        requireRelationStage(stage);
        TaskStageAccess access = taskStageGateway.getAnnotatorStage(
                taskId, docId, STAGE, currentUser.id(), false);
        if (STATUS_COMPLETED.equals(access.stageStatus())) {
            throw stageMismatch("当前阶段已完成");
        }
        List<StageElement> elements = elementBase(access);
        RelationVersionData draft = toDraftView(
                support.findDraft(taskId, docId, STAGE, currentUser.id()));
        AnnotationSlot slot = support.findSlot(taskId, docId, STAGE, currentUser.id());
        RelationVersionData current = toCurrentVersion(slot);
        return new AnnotationRelationMineResponse(
                taskId,
                docId,
                STAGE,
                access.stageStatus(),
                support.isLocked(access),
                !support.isLocked(access),
                new WorkbenchDocument(
                        access.docId(), access.docName(), access.fullText(),
                        access.reasoningStart(), access.reasoningEnd()),
                elements,
                draft == null ? null : new RelationDraftView(draft.relations(), draft.layout(), draft.updatedAt()),
                current == null ? null : new AnnotationRelationVersion(
                        current.id(), current.submittedAt(), current.relations(), current.layout()));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RelationDraftView saveDraft(
            String taskId, String docId, String stage, RelationDraftRequest request, CurrentUser currentUser) {
        support.requireOrdinaryCaller(currentUser);
        requireRelationStage(stage);
        requireRelationRequest(request == null ? null : request.getRelations(),
                request == null ? null : request.getLayout(), request == null || request.hasUnknownFields());
        if (request == null) {
            throw validation("请求不能为空");
        }

        TaskStageAccess access = taskStageGateway.getAnnotatorStage(
                taskId, docId, STAGE, currentUser.id(), true);
        support.ensureWritable(access);
        List<StageElement> elements = elementBase(access);
        List<AnnotationRelation> relations = validateRelations(request.getRelations(), elements);
        JsonNode layout = normalizeLayout(request.getLayout());

        LocalDateTime now = LocalDateTime.now();
        String contentJson = writeJson(new SubmittedRelationContent(relations, layout));
        support.saveDraftContent(taskId, docId, STAGE, currentUser.id(), contentJson, now);
        return new RelationDraftView(relations, layout, now.toString());
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AnnotationSubmitResponse submit(
            String taskId, String docId, String stage, RelationSubmitRequest request, CurrentUser currentUser) {
        support.requireOrdinaryCaller(currentUser);
        requireRelationStage(stage);
        if (request == null) {
            throw validation("请求不能为空");
        }
        requireRelationRequest(request.getRelations(), request.getLayout(), request.hasUnknownFields());
        String requestId = support.requireRequestId(request.getRequestId());

        taskStageGateway.requireAnnotatorRole(taskId, currentUser.id());
        String operation = support.submitOperation(taskId, docId, STAGE);
        LocalDateTime nowBefore = LocalDateTime.now();
        RequestIdempotency existing = support.findIdempotency(currentUser.id(), operation, requestId);
        if (support.isUsable(existing, nowBefore)) {
            return support.readIdempotentResponse(existing, AnnotationSubmitResponse.class);
        }

        TaskStageAccess access = taskStageGateway.getAnnotatorStage(
                taskId, docId, STAGE, currentUser.id(), true);
        LocalDateTime now = LocalDateTime.now();
        RequestIdempotency afterLock = support.findIdempotency(currentUser.id(), operation, requestId);
        if (support.isUsable(afterLock, now)) {
            return support.readIdempotentResponse(afterLock, AnnotationSubmitResponse.class);
        }
        if (afterLock != null) {
            support.deleteIdempotency(afterLock);
        }
        support.ensureWritable(access);

        List<StageElement> elements = elementBase(access);
        List<AnnotationRelation> relations = validateRelations(request.getRelations(), elements);
        JsonNode layout = normalizeLayout(request.getLayout());

        String versionId = newId();
        AnnotationVersion version = new AnnotationVersion();
        version.setId(versionId);
        version.setDocId(docId);
        version.setStage(STAGE);
        version.setAuthorId(currentUser.id());
        version.setStatus(VERSION_SUBMITTED);
        version.setLayoutJson(layout == null ? null : writeJson(layout));
        version.setCreatedAt(now);
        versionRepository.insert(version);
        int seq = 1;
        for (AnnotationRelation relation : relations) {
            Relation row = new Relation();
            row.setId(newId());
            row.setVersionId(versionId);
            row.setRelationKey(relation.key());
            row.setKind(relation.kind());
            row.setOperandsJson(writeJson(relation.operands()));
            row.setSeq(seq++);
            relationRepository.insert(row);
        }
        support.upsertSlot(taskId, docId, STAGE, currentUser.id(), versionId, access.adjudicationRound(), now);
        String stageStatus = support.afterSubmitStageStatus(access);
        AnnotationSubmitResponse response = new AnnotationSubmitResponse(
                versionId, stageStatus, now.toString());
        support.saveIdempotency(currentUser.id(), operation, requestId, response, now);
        return response;
    }

    private List<StageElement> elementBase(TaskStageAccess access) {
        StageSnapshot snapshot = support.confirmedSnapshot(access.taskId(), access.docId(), PREVIOUS_STAGE);
        List<StageElement> elements = snapshot.elements().stream()
                .sorted(Comparator.comparingInt(StageElement::seq))
                .toList();
        if (elements.isEmpty()) {
            throw stageMismatch("统一要素版本没有要素基础");
        }
        return elements;
    }

    private List<AnnotationRelation> validateRelations(
            List<RelationRequest> relationRequests, List<StageElement> elements) {
        List<AnnotationRelation> relations = new ArrayList<>();
        if (relationRequests != null) {
            for (RelationRequest request : relationRequests) {
                List<AnnotationRelationOperand> operands = new ArrayList<>();
                if (request.getOperands() != null) {
                    for (RelationOperandRequest operand : request.getOperands()) {
                        operands.add(new AnnotationRelationOperand(operand.getKind(), operand.getKey()));
                    }
                }
                relations.add(new AnnotationRelation(request.getKey(), request.getKind(), operands));
            }
        }
        try {
            AnnotationRelationRules.validate(relations, elements.stream().map(StageElement::key).toList());
        } catch (AnnotationRuleException exception) {
            throw validation(exception.getMessage());
        }
        return relations;
    }

    private static void requireRelationRequest(
            List<RelationRequest> relations, JsonNode layout, boolean unknownFields) {
        if (unknownFields) {
            throw validation("关系阶段请求不能包含要素、标签、边界或其他未知字段");
        }
        if (relations != null) {
            for (RelationRequest relation : relations) {
                if (relation == null || relation.hasUnknownFields()) {
                    throw validation("关系对象不能为空，也不能包含未知字段");
                }
                if (relation.getOperands() != null) {
                    for (RelationOperandRequest operand : relation.getOperands()) {
                        if (operand == null || operand.hasUnknownFields()) {
                            throw validation("关系操作数不能为空，也不能包含未知字段");
                        }
                    }
                }
            }
        }
    }

    private JsonNode normalizeLayout(JsonNode layout) {
        return layout == null || layout.isNull() ? null : layout;
    }

    private RelationVersionData toDraftView(
            com.legalarg.annotator.modules.annotation.entity.AnnotationDraft draft) {
        if (draft == null) {
            return null;
        }
        try {
            SubmittedRelationContent content = draft.getContentJson() == null
                    || draft.getContentJson().isBlank()
                    ? new SubmittedRelationContent(List.of(), null)
                    : objectMapper.readValue(draft.getContentJson(), SubmittedRelationContent.class);
            return new RelationVersionData(
                    null, content.relations(), content.layout(), draft.getUpdatedAt().toString());
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("关系草稿无法解析", exception);
        }
    }

    private RelationVersionData toCurrentVersion(AnnotationSlot slot) {
        if (slot == null || slot.getLatestVersionId() == null) {
            return null;
        }
        AnnotationVersion version = versionRepository.selectById(slot.getLatestVersionId());
        if (version == null || !STAGE.equals(version.getStage())) {
            return null;
        }
        List<Relation> rows = relationRepository.selectList(
                Wrappers.<Relation>lambdaQuery()
                        .eq(Relation::getVersionId, version.getId())
                        .orderByAsc(Relation::getSeq));
        List<AnnotationRelation> relations = rows.stream()
                .map(row -> new AnnotationRelation(
                        row.getRelationKey(), row.getKind(), readOperands(row.getOperandsJson())))
                .toList();
        JsonNode layout = parseJson(version.getLayoutJson());
        return new RelationVersionData(
                version.getId(), relations, layout, version.getCreatedAt().toString());
    }

    private List<AnnotationRelationOperand> readOperands(String operandsJson) {
        try {
            return objectMapper.readValue(
                    operandsJson == null ? "[]" : operandsJson,
                    new com.fasterxml.jackson.core.type.TypeReference<List<AnnotationRelationOperand>>() {
                    });
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("关系操作数无法解析", exception);
        }
    }

    private JsonNode parseJson(String json) {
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
            throw new IllegalStateException("内容无法序列化", exception);
        }
    }

    private static void requireRelationStage(String stage) {
        if (!STAGE.equals(stage)) {
            throw stageMismatch("当前阶段不是关系阶段");
        }
    }

    private static ApiException validation(String message) {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", message);
    }

    private static ApiException stageMismatch(String message) {
        return new ApiException(HttpStatus.CONFLICT, "STAGE_MISMATCH", message);
    }

    private record RelationVersionData(
            String id,
            List<AnnotationRelation> relations,
            JsonNode layout,
            String updatedAt) {
        String submittedAt() {
            return updatedAt;
        }
    }
}

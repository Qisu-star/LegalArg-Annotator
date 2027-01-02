package com.legalarg.annotator.modules.annotation.application;

import static com.legalarg.annotator.modules.annotation.application.AnnotationStageSupport.newId;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalarg.annotator.common.annotation.AnnotationRuleException;
import com.legalarg.annotator.common.annotation.ElementAssignment;
import com.legalarg.annotator.common.annotation.StageElement;
import com.legalarg.annotator.common.annotation.StageSnapshot;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.idempotency.RequestIdempotency;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.annotation.domain.ElementValidator;
import com.legalarg.annotator.modules.annotation.dto.AnnotationElementMineResponse;
import com.legalarg.annotator.modules.annotation.dto.AnnotationElementVersion;
import com.legalarg.annotator.modules.annotation.dto.AnnotationSubmitResponse;
import com.legalarg.annotator.modules.annotation.dto.ElementAssignmentRequest;
import com.legalarg.annotator.modules.annotation.dto.ElementDraftRequest;
import com.legalarg.annotator.modules.annotation.dto.ElementDraftView;
import com.legalarg.annotator.modules.annotation.dto.ElementSubmitRequest;
import com.legalarg.annotator.modules.annotation.dto.WorkbenchDocument;
import com.legalarg.annotator.modules.annotation.entity.AnnotationSlot;
import com.legalarg.annotator.modules.annotation.entity.AnnotationVersion;
import com.legalarg.annotator.modules.annotation.entity.Element;
import com.legalarg.annotator.modules.annotation.repository.AnnotationSlotRepository;
import com.legalarg.annotator.modules.annotation.repository.AnnotationVersionRepository;
import com.legalarg.annotator.modules.annotation.repository.ElementRepository;
import com.legalarg.annotator.modules.guide.application.GuideService;
import com.legalarg.annotator.modules.task.application.TaskStageGateway;
import com.legalarg.annotator.modules.task.dto.TaskStageAccess;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 008 要素阶段工作台后端：在已确认统一切割快照上做 1:1 要素标签草稿与提交。
 */
@Service
public class ElementAnnotationService {

    private static final String STAGE = "element";
    private static final String STAGE_CUTTING = "cutting";
    private static final String STAGE_ANNOTATING = "annotating";
    private static final String STAGE_PENDING_ADJUDICATION = "pending_adjudication";
    private static final String STATUS_COMPLETED = "completed";
    private static final String VERSION_SUBMITTED = "submitted";
    private static final TypeReference<List<ElementAssignment>> ASSIGNMENT_LIST = new TypeReference<>() {
    };

    private final TaskStageGateway taskStageGateway;
    private final AnnotationStageSupport support;
    private final AnnotationVersionRepository versionRepository;
    private final ElementRepository elementRepository;
    private final AnnotationSlotRepository slotRepository;
    private final ObjectMapper objectMapper;
    private final GuideService guideService;

    public ElementAnnotationService(
            TaskStageGateway taskStageGateway,
            AnnotationStageSupport support,
            AnnotationVersionRepository versionRepository,
            ElementRepository elementRepository,
            AnnotationSlotRepository slotRepository,
            ObjectMapper objectMapper,
            GuideService guideService) {
        this.taskStageGateway = taskStageGateway;
        this.support = support;
        this.versionRepository = versionRepository;
        this.elementRepository = elementRepository;
        this.slotRepository = slotRepository;
        this.objectMapper = objectMapper;
        this.guideService = guideService;
    }

    @Transactional(readOnly = true)
    public AnnotationElementMineResponse getMyState(
            String taskId, String docId, String stage, CurrentUser currentUser) {
        support.requireOrdinaryCaller(currentUser);
        requireElementStage(stage);
        TaskStageAccess access = taskStageGateway.getAnnotatorStage(
                taskId, docId, STAGE, currentUser.id(), false);
        if (STATUS_COMPLETED.equals(access.stageStatus())) {
            throw stageMismatch("当前阶段已完成");
        }

        List<StageElement> base = cuttingBase(access);
        ElementDraftView draft = toDraftView(support.findDraft(taskId, docId, STAGE, currentUser.id()), base);
        AnnotationSlot slot = support.findSlot(taskId, docId, STAGE, currentUser.id());
        AnnotationElementVersion current = toCurrentVersion(slot, base);
        return new AnnotationElementMineResponse(
                taskId,
                docId,
                STAGE,
                access.stageStatus(),
                support.isLocked(access),
                !support.isLocked(access),
                new WorkbenchDocument(
                        access.docId(), access.docName(), access.fullText(),
                        access.reasoningStart(), access.reasoningEnd()),
                base,
                draft,
                current);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ElementDraftView saveDraft(
            String taskId, String docId, String stage, ElementDraftRequest request, CurrentUser currentUser) {
        support.requireOrdinaryCaller(currentUser);
        requireElementStage(stage);
        requireRequestBody(request);
        if (request.hasUnknownFields()) {
            throw validation("要素阶段请求不能包含关系、图示、边界、顺序或其他未知字段");
        }
        if (request.getElements() == null) {
            throw validation("elements 不能为空");
        }
        if (request.getElements().stream().anyMatch(java.util.Objects::isNull)
                || request.getElements().stream().anyMatch(ElementAssignmentRequest::hasUnknownFields)) {
            throw validation("要素分配不能为空，也不能包含边界、顺序或其他未知字段");
        }

        TaskStageAccess access = taskStageGateway.getAnnotatorStage(
                taskId, docId, STAGE, currentUser.id(), true);
        support.ensureWritable(access);
        List<StageElement> base = cuttingBase(access);
        List<String> guideTags = guideTags(access.guideId());
        List<ElementAssignment> assignments = validateDraft(toAssignments(request.getElements()), base, guideTags);

        LocalDateTime now = LocalDateTime.now();
        String contentJson = writeJson(assignments);
        support.saveDraftContent(taskId, docId, STAGE, currentUser.id(), contentJson, now);
        return new ElementDraftView(assignments, now.toString());
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AnnotationSubmitResponse submit(
            String taskId, String docId, String stage, ElementSubmitRequest request, CurrentUser currentUser) {
        support.requireOrdinaryCaller(currentUser);
        requireElementStage(stage);
        requireRequestBody(request);
        if (request.hasUnknownFields() || request.getElements() == null
                || request.getElements().stream().anyMatch(java.util.Objects::isNull)
                || request.getElements().stream().anyMatch(ElementAssignmentRequest::hasUnknownFields)) {
            throw validation("要素提交不能包含边界、顺序、关系、图示或其他未知字段");
        }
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

        List<StageElement> base = cuttingBase(access);
        List<String> guideTags = guideTags(access.guideId());
        List<ElementAssignment> assignments = validateSubmit(toAssignments(request.getElements()), base, guideTags);

        String versionId = newId();
        AnnotationVersion version = new AnnotationVersion();
        version.setId(versionId);
        version.setDocId(docId);
        version.setStage(STAGE);
        version.setAuthorId(currentUser.id());
        version.setStatus(VERSION_SUBMITTED);
        version.setCreatedAt(now);
        versionRepository.insert(version);
        for (ElementAssignment assignment : assignments) {
            Element element = new Element();
            element.setId(newId());
            element.setVersionId(versionId);
            element.setElementKey(assignment.key());
            element.setPrimaryLabel(assignment.primaryTag());
            element.setSubType(assignment.subType());
            elementRepository.insert(element);
        }
        support.upsertSlot(taskId, docId, STAGE, currentUser.id(), versionId, access.adjudicationRound(), now);
        String stageStatus = support.afterSubmitStageStatus(access);
        AnnotationSubmitResponse response = new AnnotationSubmitResponse(
                versionId, stageStatus, now.toString());
        support.saveIdempotency(currentUser.id(), operation, requestId, response, now);
        return response;
    }

    private List<StageElement> cuttingBase(TaskStageAccess access) {
        StageSnapshot snapshot = support.confirmedSnapshot(access.taskId(), access.docId(), STAGE_CUTTING);
        List<StageElement> elements = snapshot.cuttingUnits().stream()
                .sorted(Comparator.comparingInt(unit -> unit.seq()))
                .map(unit -> new StageElement(unit.key(), unit.seq(), unit.start(), unit.end(), null, null))
                .toList();
        if (elements.isEmpty()) {
            throw stageMismatch("统一切割版本没有要素基础");
        }
        return elements;
    }

    private List<String> guideTags(String guideId) {
        if (guideId == null || guideId.isBlank()) {
            return List.of();
        }
        return guideService.getGuide(guideId).tags();
    }

    private List<ElementAssignment> validateDraft(
            List<ElementAssignment> assignments, List<StageElement> base, List<String> guideTags) {
        try {
            return ElementValidator.validateDraft(assignments, base, guideTags);
        } catch (AnnotationRuleException exception) {
            throw validation(exception.getMessage());
        }
    }

    private List<ElementAssignment> validateSubmit(
            List<ElementAssignment> assignments, List<StageElement> base, List<String> guideTags) {
        try {
            return ElementValidator.validateSubmit(assignments, base, guideTags);
        } catch (AnnotationRuleException exception) {
            throw validation(exception.getMessage());
        }
    }

    private List<ElementAssignment> toAssignments(List<ElementAssignmentRequest> elements) {
        List<ElementAssignment> assignments = new ArrayList<>();
        for (ElementAssignmentRequest element : elements) {
            assignments.add(new ElementAssignment(
                    element.getKey(), element.getPrimaryTag(), element.getSubType()));
        }
        return assignments;
    }

    private ElementDraftView toDraftView(
            com.legalarg.annotator.modules.annotation.entity.AnnotationDraft draft,
            List<StageElement> base) {
        if (draft == null) {
            return null;
        }
        try {
            List<ElementAssignment> values = draft.getContentJson() == null || draft.getContentJson().isBlank()
                    ? List.of()
                    : objectMapper.readValue(draft.getContentJson(), ASSIGNMENT_LIST);
            return new ElementDraftView(orderByBase(values, base), draft.getUpdatedAt().toString());
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("要素草稿无法解析", exception);
        }
    }

    private AnnotationElementVersion toCurrentVersion(
            AnnotationSlot slot, List<StageElement> base) {
        if (slot == null || slot.getLatestVersionId() == null) {
            return null;
        }
        AnnotationVersion version = versionRepository.selectById(slot.getLatestVersionId());
        if (version == null || !STAGE.equals(version.getStage())) {
            return null;
        }
        List<ElementAssignment> assignments = elementRepository.selectList(
                        Wrappers.<Element>lambdaQuery().eq(Element::getVersionId, version.getId()))
                .stream()
                .map(element -> new ElementAssignment(
                        element.getElementKey(), element.getPrimaryLabel(), element.getSubType()))
                .toList();
        return new AnnotationElementVersion(
                version.getId(), version.getCreatedAt().toString(), orderByBase(assignments, base));
    }

    /**
     * 标签分配按统一基础顺序返回；草稿和版本中只能出现基础集合内的 key。
     */
    private List<ElementAssignment> orderByBase(
            List<ElementAssignment> values, List<StageElement> base) {
        Map<String, ElementAssignment> byKey = new LinkedHashMap<>();
        for (ElementAssignment value : values) {
            byKey.put(value.key(), value);
        }
        List<ElementAssignment> ordered = new ArrayList<>();
        for (StageElement element : base) {
            ElementAssignment value = byKey.get(element.key());
            if (value != null) {
                ordered.add(value);
            }
        }
        return ordered;
    }

    private static void requireElementStage(String stage) {
        if (!STAGE.equals(stage)) {
            throw stageMismatch("当前阶段不是要素阶段");
        }
    }

    private static void requireRequestBody(Object request) {
        if (request == null) {
            throw validation("请求不能为空");
        }
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("内容无法序列化", exception);
        }
    }

    private static ApiException validation(String message) {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", message);
    }

    private static ApiException stageMismatch(String message) {
        return new ApiException(HttpStatus.CONFLICT, "STAGE_MISMATCH", message);
    }
}

package com.legalarg.annotator.modules.annotation.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.f4b6a3.ulid.UlidCreator;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.annotation.domain.CuttingUnitRange;
import com.legalarg.annotator.modules.annotation.domain.CuttingValidationException;
import com.legalarg.annotator.modules.annotation.domain.CuttingValidator;
import com.legalarg.annotator.modules.annotation.dto.AnnotationCuttingVersion;
import com.legalarg.annotator.modules.annotation.dto.AnnotationDraftView;
import com.legalarg.annotator.modules.annotation.dto.AnnotationMineResponse;
import com.legalarg.annotator.modules.annotation.dto.AnnotationSubmitResponse;
import com.legalarg.annotator.modules.annotation.dto.CuttingDraftRequest;
import com.legalarg.annotator.modules.annotation.dto.CuttingSubmitRequest;
import com.legalarg.annotator.modules.annotation.dto.CuttingUnitRequest;
import com.legalarg.annotator.modules.annotation.dto.CuttingUnitView;
import com.legalarg.annotator.modules.annotation.dto.CuttingVersionUnit;
import com.legalarg.annotator.modules.annotation.dto.WorkbenchDocument;
import com.legalarg.annotator.modules.annotation.entity.AnnotationDraft;
import com.legalarg.annotator.modules.annotation.entity.AnnotationSlot;
import com.legalarg.annotator.modules.annotation.entity.CuttingUnit;
import com.legalarg.annotator.modules.annotation.entity.CuttingVersion;
import com.legalarg.annotator.common.idempotency.RequestIdempotency;
import com.legalarg.annotator.common.idempotency.RequestIdempotencyRepository;
import com.legalarg.annotator.modules.annotation.repository.AnnotationDraftRepository;
import com.legalarg.annotator.modules.annotation.repository.AnnotationSlotRepository;
import com.legalarg.annotator.modules.annotation.repository.CuttingUnitRepository;
import com.legalarg.annotator.modules.annotation.repository.CuttingVersionRepository;
import com.legalarg.annotator.modules.task.application.TaskStageGateway;
import com.legalarg.annotator.modules.task.dto.TaskStageAccess;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 006/007 标注草稿、读取状态与切割提交应用服务。
 *
 * <p>阶段 1 仅实现 cutting；element/relation 由 008/009 扩展。草稿与版本按
 * （任务、文书、阶段、作者）隔离；提交时在阶段行锁内串行化并检查全部标注员是否提交。</p>
 */
@Service
public class AnnotationService {

    private static final String STAGE_CUTTING = "cutting";
    private static final String STAGE_ANNOTATING = "annotating";
    private static final String STAGE_PENDING_ADJUDICATION = "pending_adjudication";
    private static final String STAGE_ADJUDICATING = "adjudicating";
    private static final String STAGE_COMPLETED = "completed";
    private static final String VERSION_SUBMITTED = "submitted";
    private static final String ACCOUNT_NORMAL = "normal";
    private static final int IDEMPOTENCY_MINUTES = 5;
    private static final TypeReference<List<CuttingUnitView>> UNIT_VIEW_LIST = new TypeReference<>() {
    };

    private final TaskStageGateway taskStageGateway;
    private final AnnotationDraftRepository draftRepository;
    private final AnnotationSlotRepository slotRepository;
    private final CuttingVersionRepository cuttingVersionRepository;
    private final CuttingUnitRepository cuttingUnitRepository;
    private final RequestIdempotencyRepository idempotencyRepository;
    private final ObjectMapper objectMapper;

    public AnnotationService(
            TaskStageGateway taskStageGateway,
            AnnotationDraftRepository draftRepository,
            AnnotationSlotRepository slotRepository,
            CuttingVersionRepository cuttingVersionRepository,
            CuttingUnitRepository cuttingUnitRepository,
            RequestIdempotencyRepository idempotencyRepository,
            ObjectMapper objectMapper) {
        this.taskStageGateway = taskStageGateway;
        this.draftRepository = draftRepository;
        this.slotRepository = slotRepository;
        this.cuttingVersionRepository = cuttingVersionRepository;
        this.cuttingUnitRepository = cuttingUnitRepository;
        this.idempotencyRepository = idempotencyRepository;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public AnnotationMineResponse getMyState(
            String taskId, String docId, String stage, CurrentUser currentUser) {
        requireOrdinaryCaller(currentUser);
        requireSupportedStage(stage);
        TaskStageAccess access = taskStageGateway.getAnnotatorStage(
                taskId, docId, stage, currentUser.id(), false);
        String stageStatus = access.stageStatus();
        if (!Set.of(STAGE_ANNOTATING, STAGE_PENDING_ADJUDICATION, STAGE_ADJUDICATING).contains(stageStatus)) {
            throw stageMismatch("当前阶段已结束或不可进入标注工作台");
        }
        boolean locked = isLocked(access);
        boolean writable = !locked && (STAGE_ANNOTATING.equals(stageStatus)
                || STAGE_PENDING_ADJUDICATION.equals(stageStatus));

        AnnotationDraft draft = findDraft(taskId, docId, stage, currentUser.id());
        AnnotationSlot slot = findSlot(taskId, docId, stage, currentUser.id());
        return new AnnotationMineResponse(
                taskId,
                docId,
                stage,
                stageStatus,
                locked,
                writable,
                new WorkbenchDocument(
                        access.docId(),
                        access.docName(),
                        access.fullText(),
                        access.reasoningStart(),
                        access.reasoningEnd()),
                draft == null ? null : toDraftView(draft),
                slot == null ? null : toCurrentVersion(slot));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AnnotationDraftView saveDraft(
            String taskId,
            String docId,
            String stage,
            CuttingDraftRequest request,
            CurrentUser currentUser) {
        requireOrdinaryCaller(currentUser);
        requireSupportedStage(stage);
        if (request == null) {
            throw validation("请求不能为空");
        }
        rejectUnknownFields(request);
        List<CuttingUnitRange> ranges = toRanges(request.getUnits());

        TaskStageAccess access = taskStageGateway.getAnnotatorStage(
                taskId, docId, stage, currentUser.id(), true);
        ensureWritable(access);
        validateDraft(ranges, access);

        List<CuttingUnitView> unitViews = toUnitViews(ranges);
        String contentJson = writeJson(unitViews);
        LocalDateTime now = LocalDateTime.now();
        AnnotationDraft existing = findDraft(taskId, docId, stage, currentUser.id());
        if (existing == null) {
            AnnotationDraft draft = new AnnotationDraft();
            draft.setId(newId());
            draft.setTaskId(taskId);
            draft.setDocId(docId);
            draft.setStage(stage);
            draft.setAuthorId(currentUser.id());
            draft.setContentJson(contentJson);
            draft.setCreatedAt(now);
            draft.setUpdatedAt(now);
            draftRepository.insert(draft);
        } else {
            existing.setContentJson(contentJson);
            existing.setUpdatedAt(now);
            draftRepository.updateById(existing);
        }
        return new AnnotationDraftView(unitViews, now.toString());
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AnnotationSubmitResponse submit(
            String taskId,
            String docId,
            String stage,
            CuttingSubmitRequest request,
            CurrentUser currentUser) {
        requireOrdinaryCaller(currentUser);
        requireSupportedStage(stage);
        if (request == null) {
            throw validation("请求不能为空");
        }
        if (request.hasUnknownFields() || unitsHaveUnknownFields(request.getUnits())) {
            throw validation("切割阶段请求不能包含要素、关系、图示或其他未知字段");
        }
        String requestId = request.getRequestId();
        if (requestId == null || requestId.isBlank() || requestId.length() > 128) {
            throw validation("requestId 必须为 1 到 128 个字符");
        }

        taskStageGateway.requireAnnotatorRole(taskId, currentUser.id());
        String operation = submitOperation(taskId, docId, stage);
        RequestIdempotency existing = findIdempotency(currentUser.id(), operation, requestId);
        if (isUsable(existing, LocalDateTime.now())) {
            return readIdempotentResponse(existing);
        }

        TaskStageAccess access = taskStageGateway.getAnnotatorStage(
                taskId, docId, stage, currentUser.id(), true);
        RequestIdempotency afterLock = findIdempotency(currentUser.id(), operation, requestId);
        if (isUsable(afterLock, LocalDateTime.now())) {
            return readIdempotentResponse(afterLock);
        }
        if (afterLock != null) {
            idempotencyRepository.deleteById(afterLock.getId());
        }
        ensureWritable(access);

        List<CuttingUnitRange> ranges = toRanges(request.getUnits());
        validateSubmit(ranges, access);

        LocalDateTime now = LocalDateTime.now();
        String versionId = newId();
        CuttingVersion version = new CuttingVersion();
        version.setId(versionId);
        version.setDocId(docId);
        version.setAuthorId(currentUser.id());
        version.setStatus(VERSION_SUBMITTED);
        version.setCreatedAt(now);
        cuttingVersionRepository.insert(version);

        int seq = 1;
        for (CuttingUnitRange range : ranges) {
            CuttingUnit unit = new CuttingUnit();
            unit.setId(newId());
            unit.setVersionId(versionId);
            unit.setStart(range.start());
            unit.setEnd(range.end());
            unit.setSeq(seq++);
            cuttingUnitRepository.insert(unit);
        }

        upsertSlot(taskId, docId, stage, currentUser.id(), versionId, access.adjudicationRound(), now);
        String stageStatus = afterSubmitStageStatus(access, taskId, docId, stage);

        AnnotationSubmitResponse response = new AnnotationSubmitResponse(
                versionId, stageStatus, now.toString());
        RequestIdempotency idempotency = new RequestIdempotency();
        idempotency.setId(newId());
        idempotency.setUserId(currentUser.id());
        idempotency.setOperation(operation);
        idempotency.setRequestId(requestId);
        idempotency.setResponseJson(writeJson(response));
        idempotency.setCreatedAt(now);
        idempotency.setExpiresAt(now.plusMinutes(IDEMPOTENCY_MINUTES));
        idempotencyRepository.insert(idempotency);
        return response;
    }

    private String afterSubmitStageStatus(
            TaskStageAccess access, String taskId, String docId, String stage) {
        List<String> annotatorIds = access.annotatorIds();
        List<AnnotationSlot> slots = slotRepository.selectList(
                Wrappers.<AnnotationSlot>lambdaQuery()
                        .eq(AnnotationSlot::getTaskId, taskId)
                        .eq(AnnotationSlot::getDocId, docId)
                        .eq(AnnotationSlot::getStage, stage));
        int currentRound = access.adjudicationRound();
        Set<String> submitted = new LinkedHashSet<>();
        for (AnnotationSlot slot : slots) {
            if (slot.getLatestVersionId() != null
                    && (slot.getSubmitRound() == null ? 0 : slot.getSubmitRound()) == currentRound) {
                submitted.add(slot.getAuthorId());
            }
        }
        boolean allSubmitted = !annotatorIds.isEmpty() && submitted.containsAll(annotatorIds);
        if (!allSubmitted) {
            return access.stageStatus();
        }
        if (STAGE_ANNOTATING.equals(access.stageStatus())) {
            taskStageGateway.transitStageStatus(
                    access.stageRowId(), STAGE_ANNOTATING, STAGE_PENDING_ADJUDICATION);
            return STAGE_PENDING_ADJUDICATION;
        }
        return access.stageStatus();
    }

    private void ensureWritable(TaskStageAccess access) {
        if (isLocked(access)) {
            throw new ApiException(HttpStatus.CONFLICT, "STAGE_LOCKED", "阶段正在裁定，标注已锁定");
        }
        if (!STAGE_ANNOTATING.equals(access.stageStatus())
                && !STAGE_PENDING_ADJUDICATION.equals(access.stageStatus())) {
            throw stageMismatch("当前阶段不可写");
        }
    }

    private void validateDraft(List<CuttingUnitRange> ranges, TaskStageAccess access) {
        try {
            CuttingValidator.validateDraft(
                    ranges, access.fullText().length(), access.reasoningStart(), access.reasoningEnd());
        } catch (CuttingValidationException exception) {
            throw validation(exception.getMessage());
        }
    }

    private void validateSubmit(List<CuttingUnitRange> ranges, TaskStageAccess access) {
        try {
            CuttingValidator.validateSubmit(
                    ranges, access.fullText().length(), access.reasoningStart(), access.reasoningEnd());
        } catch (CuttingValidationException exception) {
            throw validation(exception.getMessage());
        }
    }

    private AnnotationDraftView toDraftView(AnnotationDraft draft) {
        try {
            List<CuttingUnitView> units = draft.getContentJson() == null || draft.getContentJson().isBlank()
                    ? List.of()
                    : objectMapper.readValue(draft.getContentJson(), UNIT_VIEW_LIST);
            return new AnnotationDraftView(units, draft.getUpdatedAt().toString());
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("草稿内容无法解析", exception);
        }
    }

    private AnnotationCuttingVersion toCurrentVersion(AnnotationSlot slot) {
        CuttingVersion version = cuttingVersionRepository.selectById(slot.getLatestVersionId());
        if (version == null) {
            return null;
        }
        List<CuttingVersionUnit> units = cuttingUnitRepository.selectList(
                        Wrappers.<CuttingUnit>lambdaQuery()
                                .eq(CuttingUnit::getVersionId, version.getId())
                                .orderByAsc(CuttingUnit::getSeq))
                .stream()
                .map(unit -> new CuttingVersionUnit(unit.getStart(), unit.getEnd(), unit.getSeq()))
                .toList();
        return new AnnotationCuttingVersion(version.getId(), version.getCreatedAt().toString(), units);
    }

    private AnnotationDraft findDraft(String taskId, String docId, String stage, String authorId) {
        return draftRepository.selectOne(Wrappers.<AnnotationDraft>lambdaQuery()
                .eq(AnnotationDraft::getTaskId, taskId)
                .eq(AnnotationDraft::getDocId, docId)
                .eq(AnnotationDraft::getStage, stage)
                .eq(AnnotationDraft::getAuthorId, authorId));
    }

    private AnnotationSlot findSlot(String taskId, String docId, String stage, String authorId) {
        return slotRepository.selectOne(Wrappers.<AnnotationSlot>lambdaQuery()
                .eq(AnnotationSlot::getTaskId, taskId)
                .eq(AnnotationSlot::getDocId, docId)
                .eq(AnnotationSlot::getStage, stage)
                .eq(AnnotationSlot::getAuthorId, authorId));
    }

    private void upsertSlot(
            String taskId,
            String docId,
            String stage,
            String authorId,
            String versionId,
            int submitRound,
            LocalDateTime now) {
        AnnotationSlot existing = findSlot(taskId, docId, stage, authorId);
        if (existing == null) {
            AnnotationSlot slot = new AnnotationSlot();
            slot.setId(newId());
            slot.setTaskId(taskId);
            slot.setDocId(docId);
            slot.setStage(stage);
            slot.setAuthorId(authorId);
            slot.setLatestVersionId(versionId);
            slot.setSubmitRound(submitRound);
            slot.setCreatedAt(now);
            slot.setUpdatedAt(now);
            slotRepository.insert(slot);
        } else {
            existing.setLatestVersionId(versionId);
            existing.setSubmitRound(submitRound);
            existing.setUpdatedAt(now);
            slotRepository.updateById(existing);
        }
    }

    private RequestIdempotency findIdempotency(String userId, String operation, String requestId) {
        return idempotencyRepository.selectOne(Wrappers.<RequestIdempotency>lambdaQuery()
                .eq(RequestIdempotency::getUserId, userId)
                .eq(RequestIdempotency::getOperation, operation)
                .eq(RequestIdempotency::getRequestId, requestId));
    }

    private boolean isUsable(RequestIdempotency record, LocalDateTime now) {
        return record != null && record.getExpiresAt() != null && record.getExpiresAt().isAfter(now);
    }

    private AnnotationSubmitResponse readIdempotentResponse(RequestIdempotency record) {
        try {
            return objectMapper.readValue(record.getResponseJson(), AnnotationSubmitResponse.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("幂等响应无法解析", exception);
        }
    }

    private List<CuttingUnitRange> toRanges(List<CuttingUnitRequest> units) {
        if (units == null) {
            return null;
        }
        return units.stream()
                .map(unit -> unit == null ? null : new CuttingUnitRange(unit.getStart(), unit.getEnd()))
                .toList();
    }

    private List<CuttingUnitView> toUnitViews(List<CuttingUnitRange> ranges) {
        return ranges.stream()
                .map(range -> new CuttingUnitView(range.start(), range.end()))
                .toList();
    }

    private boolean unitsHaveUnknownFields(List<CuttingUnitRequest> units) {
        if (units == null) {
            return false;
        }
        return units.stream().anyMatch(unit -> unit != null && unit.hasUnknownFields());
    }

    private void rejectUnknownFields(CuttingDraftRequest request) {
        if (request.hasUnknownFields() || unitsHaveUnknownFields(request.getUnits())) {
            throw validation("切割阶段请求不能包含要素、关系、图示或其他未知字段");
        }
    }

    private void requireSupportedStage(String stage) {
        if (!STAGE_CUTTING.equals(stage)) {
            throw stageMismatch("当前后端仅实现切割阶段");
        }
    }

    private boolean isLocked(TaskStageAccess access) {
        return access.stageLocked() || STAGE_ADJUDICATING.equals(access.stageStatus());
    }

    private String submitOperation(String taskId, String docId, String stage) {
        return "006:submit:" + taskId + ":" + docId + ":" + stage;
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("内容无法序列化", exception);
        }
    }

    private static String newId() {
        return UlidCreator.getUlid().toString().toUpperCase();
    }

    private void requireOrdinaryCaller(CurrentUser currentUser) {
        if (currentUser == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "请先登录");
        }
        if (currentUser.isAdmin() || !ACCOUNT_NORMAL.equals(currentUser.accountType())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "仅普通用户可访问标注工作台");
        }
    }

    private static ApiException validation(String message) {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", message);
    }

    private static ApiException stageMismatch(String message) {
        return new ApiException(HttpStatus.CONFLICT, "STAGE_MISMATCH", message);
    }
}

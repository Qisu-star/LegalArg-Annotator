package com.legalarg.annotator.modules.annotation.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalarg.annotator.common.annotation.ConfirmedStageSnapshotQuery;
import com.legalarg.annotator.common.annotation.StageSnapshot;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.idempotency.RequestIdempotency;
import com.legalarg.annotator.common.idempotency.RequestIdempotencyRepository;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.annotation.entity.AnnotationDraft;
import com.legalarg.annotator.modules.annotation.entity.AnnotationSlot;
import com.legalarg.annotator.modules.annotation.repository.AnnotationDraftRepository;
import com.legalarg.annotator.modules.annotation.repository.AnnotationSlotRepository;
import com.legalarg.annotator.modules.task.application.TaskStageGateway;
import com.legalarg.annotator.modules.task.dto.TaskStageAccess;
import java.time.LocalDateTime;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 006/008/009 共用的阶段行锁、草稿、幂等与阶段推进支撑。
 *
 * <p>不负责切割/要素/关系内容规则；内容校验由各阶段服务完成。提交/草稿调用方必须已经
 * 通过 {@link TaskStageGateway} 以行锁读取阶段上下文（写操作）。</p>
 */
@Service
public class AnnotationStageSupport {

    private static final String STAGE_ANNOTATING = "annotating";
    private static final String STAGE_PENDING_ADJUDICATION = "pending_adjudication";
    private static final String STAGE_ADJUDICATING = "adjudicating";
    private static final int IDEMPOTENCY_MINUTES = 5;

    private final TaskStageGateway taskStageGateway;
    private final AnnotationDraftRepository draftRepository;
    private final AnnotationSlotRepository slotRepository;
    private final RequestIdempotencyRepository idempotencyRepository;
    private final ConfirmedStageSnapshotQuery confirmedStageSnapshotQuery;
    private final ObjectMapper objectMapper;

    public AnnotationStageSupport(
            TaskStageGateway taskStageGateway,
            AnnotationDraftRepository draftRepository,
            AnnotationSlotRepository slotRepository,
            RequestIdempotencyRepository idempotencyRepository,
            ConfirmedStageSnapshotQuery confirmedStageSnapshotQuery,
            ObjectMapper objectMapper) {
        this.taskStageGateway = taskStageGateway;
        this.draftRepository = draftRepository;
        this.slotRepository = slotRepository;
        this.idempotencyRepository = idempotencyRepository;
        this.confirmedStageSnapshotQuery = confirmedStageSnapshotQuery;
        this.objectMapper = objectMapper;
    }

    public void requireOrdinaryCaller(CurrentUser currentUser) {
        if (currentUser == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "请先登录");
        }
        if (currentUser.isAdmin() || !"normal".equals(currentUser.accountType())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "仅普通用户可访问标注工作台");
        }
    }

    public boolean isLocked(TaskStageAccess access) {
        return access.stageLocked() || STAGE_ADJUDICATING.equals(access.stageStatus());
    }

    public void ensureWritable(TaskStageAccess access) {
        if (isLocked(access)) {
            throw new ApiException(HttpStatus.CONFLICT, "STAGE_LOCKED", "阶段正在裁定，标注已锁定");
        }
        if (!STAGE_ANNOTATING.equals(access.stageStatus())
                && !STAGE_PENDING_ADJUDICATION.equals(access.stageStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "STAGE_MISMATCH", "当前阶段不可写");
        }
    }

    public String requireRequestId(String requestId) {
        if (requestId == null || requestId.isBlank() || requestId.length() > 128) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED",
                    "requestId 必须为 1 到 128 个字符");
        }
        return requestId;
    }

    public String submitOperation(String taskId, String docId, String stage) {
        return "006:submit:" + taskId + ":" + docId + ":" + stage;
    }

    public AnnotationDraft findDraft(String taskId, String docId, String stage, String authorId) {
        return draftRepository.selectOne(Wrappers.<AnnotationDraft>lambdaQuery()
                .eq(AnnotationDraft::getTaskId, taskId)
                .eq(AnnotationDraft::getDocId, docId)
                .eq(AnnotationDraft::getStage, stage)
                .eq(AnnotationDraft::getAuthorId, authorId));
    }

    public AnnotationDraft saveDraftContent(
            String taskId,
            String docId,
            String stage,
            String authorId,
            String contentJson,
            LocalDateTime now) {
        AnnotationDraft existing = findDraft(taskId, docId, stage, authorId);
        if (existing == null) {
            AnnotationDraft draft = new AnnotationDraft();
            draft.setId(newId());
            draft.setTaskId(taskId);
            draft.setDocId(docId);
            draft.setStage(stage);
            draft.setAuthorId(authorId);
            draft.setContentJson(contentJson);
            draft.setCreatedAt(now);
            draft.setUpdatedAt(now);
            draftRepository.insert(draft);
            return draft;
        }
        existing.setContentJson(contentJson);
        existing.setUpdatedAt(now);
        draftRepository.updateById(existing);
        return existing;
    }

    public AnnotationSlot findSlot(String taskId, String docId, String stage, String authorId) {
        return slotRepository.selectOne(Wrappers.<AnnotationSlot>lambdaQuery()
                .eq(AnnotationSlot::getTaskId, taskId)
                .eq(AnnotationSlot::getDocId, docId)
                .eq(AnnotationSlot::getStage, stage)
                .eq(AnnotationSlot::getAuthorId, authorId));
    }

    public void upsertSlot(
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

    public RequestIdempotency findIdempotency(String userId, String operation, String requestId) {
        return idempotencyRepository.selectOne(Wrappers.<RequestIdempotency>lambdaQuery()
                .eq(RequestIdempotency::getUserId, userId)
                .eq(RequestIdempotency::getOperation, operation)
                .eq(RequestIdempotency::getRequestId, requestId));
    }

    public boolean isUsable(RequestIdempotency record, LocalDateTime now) {
        return record != null && record.getExpiresAt() != null && record.getExpiresAt().isAfter(now);
    }

    public void deleteIdempotency(RequestIdempotency record) {
        if (record != null) {
            idempotencyRepository.deleteById(record.getId());
        }
    }

    public <T> T readIdempotentResponse(RequestIdempotency record, Class<T> type) {
        try {
            return objectMapper.readValue(record.getResponseJson(), type);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("幂等响应无法解析", exception);
        }
    }

    public void saveIdempotency(
            String userId,
            String operation,
            String requestId,
            Object response,
            LocalDateTime now) {
        try {
            RequestIdempotency idempotency = new RequestIdempotency();
            idempotency.setId(newId());
            idempotency.setUserId(userId);
            idempotency.setOperation(operation);
            idempotency.setRequestId(requestId);
            idempotency.setResponseJson(objectMapper.writeValueAsString(response));
            idempotency.setCreatedAt(now);
            idempotency.setExpiresAt(now.plusMinutes(IDEMPOTENCY_MINUTES));
            idempotencyRepository.insert(idempotency);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("响应无法序列化", exception);
        }
    }

    /**
     * 008/009 提交后的统一阶段推进：所有标注员在当前重开轮次都已有提交时，annotating → pending。
     */
    public String afterSubmitStageStatus(TaskStageAccess access) {
        List<String> annotatorIds = access.annotatorIds();
        List<AnnotationSlot> slots = slotRepository.selectList(
                Wrappers.<AnnotationSlot>lambdaQuery()
                        .eq(AnnotationSlot::getTaskId, access.taskId())
                        .eq(AnnotationSlot::getDocId, access.docId())
                        .eq(AnnotationSlot::getStage, access.stage()));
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

    public StageSnapshot confirmedSnapshot(String taskId, String docId, String stage) {
        String snapshotJson = confirmedStageSnapshotQuery.findConfirmed(taskId, docId, stage)
                .map(view -> view.snapshotJson())
                .orElse(null);
        if (snapshotJson == null) {
            throw new ApiException(HttpStatus.CONFLICT, "STAGE_MISMATCH",
                    "上一阶段的统一版本尚未确认，当前阶段不可进入");
        }
        try {
            return objectMapper.readValue(snapshotJson, StageSnapshot.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("阶段统一快照无法解析", exception);
        }
    }

    public static String newId() {
        return com.github.f4b6a3.ulid.UlidCreator.getUlid().toString().toUpperCase();
    }
}

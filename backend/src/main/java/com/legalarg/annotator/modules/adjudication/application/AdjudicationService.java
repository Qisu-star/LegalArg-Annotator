package com.legalarg.annotator.modules.adjudication.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.f4b6a3.ulid.UlidCreator;
import com.legalarg.annotator.common.annotation.AnnotationRelation;
import com.legalarg.annotator.common.annotation.AnnotationRelationOperand;
import com.legalarg.annotator.common.annotation.AnnotationRelationRules;
import com.legalarg.annotator.common.annotation.AnnotationRuleException;
import com.legalarg.annotator.common.annotation.AnnotationVersionAdoption;
import com.legalarg.annotator.common.annotation.ElementAssignment;
import com.legalarg.annotator.common.annotation.StageCuttingUnit;
import com.legalarg.annotator.common.annotation.StageElement;
import com.legalarg.annotator.common.annotation.StageSnapshot;
import com.legalarg.annotator.common.annotation.SubmittedAnnotationQuery;
import com.legalarg.annotator.common.annotation.SubmittedAnnotationView;
import com.legalarg.annotator.common.annotation.SubmittedCuttingContent;
import com.legalarg.annotator.common.annotation.SubmittedElementContent;
import com.legalarg.annotator.common.annotation.SubmittedRelationContent;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.idempotency.IdempotencyService;
import com.legalarg.annotator.common.idempotency.RequestIdempotency;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.adjudication.domain.AdjudicationAssembler;
import com.legalarg.annotator.modules.adjudication.domain.AdjudicationRules;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationActionResponse;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationCommentRequest;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationCommentView;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationCommentsResponse;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationConfirmRequest;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationConfirmResponse;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationCuttingUnit;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationDetailView;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationDraftRequest;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationExpertView;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationPendingView;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationRejectRequest;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationResultRequest;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationResultView;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationStartRequest;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationSubmissionView;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationTransferRequest;
import com.legalarg.annotator.modules.adjudication.dto.ConsistencySummaryView;
import com.legalarg.annotator.modules.adjudication.dto.CuttingBoundaryDiffView;
import com.legalarg.annotator.modules.adjudication.dto.ElementDiffView;
import com.legalarg.annotator.modules.adjudication.dto.RelationDiffView;
import com.legalarg.annotator.modules.adjudication.dto.SourceMappingView;
import com.legalarg.annotator.modules.adjudication.entity.AdjudicationComment;
import com.legalarg.annotator.modules.adjudication.entity.AdjudicationVersion;
import com.legalarg.annotator.modules.adjudication.entity.SourceMapping;
import com.legalarg.annotator.modules.adjudication.repository.AdjudicationCommentRepository;
import com.legalarg.annotator.modules.adjudication.repository.AdjudicationVersionRepository;
import com.legalarg.annotator.modules.adjudication.repository.SourceMappingRepository;
import com.legalarg.annotator.modules.annotation.domain.CuttingUnitRange;
import com.legalarg.annotator.modules.annotation.domain.CuttingValidationException;
import com.legalarg.annotator.modules.annotation.domain.CuttingValidator;
import com.legalarg.annotator.modules.annotation.domain.ElementValidator;
import com.legalarg.annotator.modules.annotation.dto.WorkbenchDocument;
import com.legalarg.annotator.modules.guide.application.GuideService;
import com.legalarg.annotator.modules.task.application.TaskStageGateway;
import com.legalarg.annotator.modules.task.dto.TaskParticipation;
import com.legalarg.annotator.modules.task.dto.TaskStageContext;
import com.legalarg.annotator.modules.user.application.UserQueryService;
import com.legalarg.annotator.modules.user.dto.AssignableUser;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 010/011 裁定后端：待裁定查看、开始、草稿、确认采纳、打回、取消、专家移交与批注读取。
 *
 * <p>权限：开始/查看待裁定由任务配置的裁定者发起；草稿写入与结束后操作只允许当前裁定权
 * （原裁定者或移交后的专家）；批注由被打回标注员读取。阶段推进均通过 TaskStageGateway
 * 行锁事务完成，提交版本来源只经 SubmittedAnnotationQuery 端口读取。</p>
 */
@Service
public class AdjudicationService {

    private static final String STAGE_PENDING = "pending_adjudication";
    private static final String STAGE_ADJUDICATING = "adjudicating";
    private static final String STAGE_ANNOTATING = "annotating";
    private static final String STAGE_COMPLETED = "completed";
    private static final String STATUS_DRAFT = "draft";
    private static final String STATUS_CONFIRMED = "confirmed";
    private static final String STATUS_REJECTED = "rejected";
    private static final String STATUS_CANCELLED = "cancelled";
    private static final double CUTTING_THRESHOLD = 0.80;

    private final TaskStageGateway taskStageGateway;
    private final SubmittedAnnotationQuery submittedAnnotationQuery;
    private final AnnotationVersionAdoption annotationVersionAdoption;
    private final AdjudicationVersionRepository adjudicationVersionRepository;
    private final SourceMappingRepository sourceMappingRepository;
    private final AdjudicationCommentRepository commentRepository;
    private final IdempotencyService idempotencyService;
    private final ObjectMapper objectMapper;
    private final UserQueryService userQueryService;
    private final GuideService guideService;

    public AdjudicationService(
            TaskStageGateway taskStageGateway,
            SubmittedAnnotationQuery submittedAnnotationQuery,
            AnnotationVersionAdoption annotationVersionAdoption,
            AdjudicationVersionRepository adjudicationVersionRepository,
            SourceMappingRepository sourceMappingRepository,
            AdjudicationCommentRepository commentRepository,
            IdempotencyService idempotencyService,
            ObjectMapper objectMapper,
            UserQueryService userQueryService,
            GuideService guideService) {
        this.taskStageGateway = taskStageGateway;
        this.submittedAnnotationQuery = submittedAnnotationQuery;
        this.annotationVersionAdoption = annotationVersionAdoption;
        this.adjudicationVersionRepository = adjudicationVersionRepository;
        this.sourceMappingRepository = sourceMappingRepository;
        this.commentRepository = commentRepository;
        this.idempotencyService = idempotencyService;
        this.objectMapper = objectMapper;
        this.userQueryService = userQueryService;
        this.guideService = guideService;
    }

    @Transactional(readOnly = true)
    public AdjudicationPendingView pending(
            String taskId, String docId, String stage, CurrentUser currentUser) {
        requireOrdinary(currentUser);
        requireStage(stage);
        TaskStageContext context = taskStageGateway.getStageContext(taskId, docId, stage, false);
        if (!STAGE_PENDING.equals(context.stageStatus())
                && !STAGE_ADJUDICATING.equals(context.stageStatus())) {
            throw stageConflict("当前阶段不是待裁定或裁定中状态");
        }
        AdjudicationVersion active = findActiveDraft(taskId, docId, stage);
        if (STAGE_PENDING.equals(context.stageStatus())) {
            if (active != null) {
                throw stageConflict("阶段状态与裁定记录不一致");
            }
            requireOriginalAdjudicator(context.task(), currentUser);
        } else {
            if (active == null) {
                throw stageConflict("当前阶段没有可恢复的裁定记录");
            }
            requireCurrentAuthority(active, currentUser, context.task());
        }
        Analysis analysis = analyze(context);
        if (analysis.submissions().isEmpty()) {
            throw noSubmissions();
        }
        String defaultBase = active != null
                ? active.getBaseVersionId()
                : AdjudicationRules.defaultBaseVersionId(
                        stage, analysis.submissions(), analysis.consistency());
        return new AdjudicationPendingView(
                taskId,
                docId,
                new WorkbenchDocument(context.docId(), context.docName(), context.fullText(),
                        context.reasoningStart(), context.reasoningEnd()),
                stage,
                context.stageStatus(),
                analysis.baseElements(),
                active == null ? null : active.getId(),
                defaultBase,
                analysis.submissions(),
                analysis.consistency(),
                analysis.cuttingDiffs(),
                analysis.elementDiffs(),
                analysis.relationDiffs());
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AdjudicationDetailView start(
            AdjudicationStartRequest request, CurrentUser currentUser) {
        requireOrdinary(currentUser);
        if (request == null || request.hasUnknownFields()) {
            throw validation("裁定开始请求包含未知字段");
        }
        String stage = request.getStage();
        requireStage(stage);
        requireText(request.getTaskId(), "taskId");
        requireText(request.getDocId(), "docId");
        String requestId = requireRequestId(request.getRequestId());
        TaskParticipation participation = taskStageGateway.getTaskParticipation(request.getTaskId());
        requireOriginalAdjudicator(participation, currentUser);
        String operation = "010:start:" + request.getTaskId() + ":" + request.getDocId() + ":" + stage;
        LocalDateTime nowBefore = LocalDateTime.now();
        Optional<RequestIdempotency> replay = idempotencyService.findUsable(
                currentUser.id(), operation, requestId, nowBefore);
        if (replay.isPresent()) {
            return idempotencyService.replay(replay.get(), AdjudicationDetailView.class);
        }

        TaskStageContext context = taskStageGateway.getStageContext(
                request.getTaskId(), request.getDocId(), stage, true);
        Optional<RequestIdempotency> afterLock = idempotencyService.findUsable(
                currentUser.id(), operation, requestId, LocalDateTime.now());
        if (afterLock.isPresent()) {
            return idempotencyService.replay(afterLock.get(), AdjudicationDetailView.class);
        }
        if (!STAGE_PENDING.equals(context.stageStatus())) {
            throw stageConflict("当前阶段没有待裁定数据或已开始裁定");
        }
        if (findActiveDraft(request.getTaskId(), request.getDocId(), stage) != null) {
            throw stageConflict("当前阶段已存在未结束的裁定");
        }
        requireOriginalAdjudicator(context.task(), currentUser);
        Analysis analysis = analyze(context);
        if (analysis.submissions().isEmpty()) {
            throw noSubmissions();
        }
        String baseVersionId = chooseBase(stage, request.getBaseVersionId(), analysis);
        AdjudicationSubmissionView base = findSubmission(analysis.submissions(), baseVersionId);
        AdjudicationResultView initial = AdjudicationAssembler.resultFromSubmission(stage, base);
        if (!AdjudicationRules.STAGE_CUTTING.equals(stage) && analysis.priorSnapshot() == null) {
            throw stageConflict("上一阶段的统一版本尚未确认");
        }

        LocalDateTime now = LocalDateTime.now();
        AdjudicationVersion record = new AdjudicationVersion();
        record.setId(newId());
        record.setTaskId(request.getTaskId());
        record.setDocId(request.getDocId());
        record.setStage(stage);
        record.setBaseVersionId(baseVersionId);
        record.setStatus(STATUS_DRAFT);
        record.setResultJson(writeJson(initial));
        record.setSelectionsJson("[]");
        record.setEditsJson("[]");
        record.setAdjudicatorId(currentUser.id());
        record.setStartedAt(now);
        record.setCreatedAt(now);
        record.setUpdatedAt(now);
        adjudicationVersionRepository.insert(record);
        if (!taskStageGateway.beginAdjudication(context.stageRowId(), now)) {
            throw stageConflict("当前阶段已不可开始裁定");
        }
        TaskStageContext activeContext = withStage(context, STAGE_ADJUDICATING, true, now);
        AdjudicationDetailView detail = detail(record, activeContext, analysis);
        idempotencyService.save(currentUser.id(), operation, requestId, detail, now);
        return detail;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AdjudicationDetailView saveDraft(
            String adjudicationId, AdjudicationDraftRequest request, CurrentUser currentUser) {
        requireOrdinary(currentUser);
        AdjudicationVersion record = requireRecord(adjudicationId);
        if (request == null || request.hasUnknownFields()) {
            throw validation("裁定草稿包含未知字段");
        }
        requireDraftStatus(record);
        TaskParticipation participation = taskStageGateway.getTaskParticipation(record.getTaskId());
        requireCurrentAuthority(record, currentUser, participation);

        TaskStageContext context = taskStageGateway.getStageContext(
                record.getTaskId(), record.getDocId(), record.getStage(), true);
        record = requireRecord(adjudicationId);
        requireCurrentAuthority(record, currentUser, context.task());
        requireDraftStatus(record);
        if (!STAGE_ADJUDICATING.equals(context.stageStatus())) {
            throw stageConflict("当前阶段不在裁定中");
        }
        Analysis analysis = analyze(context);
        AdjudicationResultView result = sanitizeDraftResult(
                record.getStage(), request.getResult(), context, analysis);
        LocalDateTime now = LocalDateTime.now();
        boolean updated = updateDraftResult(record.getId(), result, request, now);
        if (!updated) {
            throw stageConflict("裁定记录状态已变化");
        }
        record = requireRecord(adjudicationId);
        return detail(record, context, analysis);
    }

    @Transactional(readOnly = true)
    public AdjudicationDetailView get(String adjudicationId, CurrentUser currentUser) {
        requireOrdinary(currentUser);
        AdjudicationVersion record = requireRecord(adjudicationId);
        requireReadAuthority(record, currentUser);
        TaskStageContext context = taskStageGateway.getStageContext(
                record.getTaskId(), record.getDocId(), record.getStage(), false, false);
        Analysis analysis = analyze(context);
        return detail(record, context, analysis);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AdjudicationConfirmResponse confirm(
            String adjudicationId, AdjudicationConfirmRequest request, CurrentUser currentUser) {
        requireOrdinary(currentUser);
        if (request == null || request.hasUnknownFields()) {
            throw validation("确认采纳请求包含未知字段");
        }
        String requestId = requireRequestId(request.getRequestId());
        AdjudicationVersion record = requireRecord(adjudicationId);
        String operation = "010:confirm:" + adjudicationId;
        LocalDateTime nowBefore = LocalDateTime.now();
        Optional<RequestIdempotency> replay = idempotencyService.findUsable(
                currentUser.id(), operation, requestId, nowBefore);
        if (replay.isPresent()) {
            return idempotencyService.replay(replay.get(), AdjudicationConfirmResponse.class);
        }
        if (!STATUS_DRAFT.equals(record.getStatus())) {
            requireReadAuthority(record, currentUser);
            if (STATUS_CONFIRMED.equals(record.getStatus())) {
                throw alreadyConfirmed(record.getId());
            }
            throw stageConflict("裁定记录已结束");
        }
        TaskParticipation participation = taskStageGateway.getTaskParticipation(record.getTaskId());
        requireCurrentAuthority(record, currentUser, participation);

        // 并发确认时第一阶段可能已推进；先锁记录所属阶段行，再以幂等记录/记录状态判定，
        // 避免同一 requestId 的并发重试被误报为 STAGE_MISMATCH。
        TaskStageContext context = taskStageGateway.getStageContext(
                record.getTaskId(), record.getDocId(), record.getStage(), true, false);
        Optional<RequestIdempotency> afterLock = idempotencyService.findUsable(
                currentUser.id(), operation, requestId, LocalDateTime.now());
        if (afterLock.isPresent()) {
            return idempotencyService.replay(afterLock.get(), AdjudicationConfirmResponse.class);
        }
        record = requireRecord(adjudicationId);
        requireCurrentAuthority(record, currentUser, context.task());
        if (STATUS_CONFIRMED.equals(record.getStatus())) {
            throw alreadyConfirmed(record.getId());
        }
        if (!STATUS_DRAFT.equals(record.getStatus())) {
            throw stageConflict("裁定记录已结束");
        }
        if (!STAGE_ADJUDICATING.equals(context.stageStatus())) {
            throw stageConflict("当前阶段不在裁定中");
        }
        Analysis analysis = analyze(context);
        if (AdjudicationRules.STAGE_CUTTING.equals(record.getStage())
                && analysis.submissions().size() >= 2
                && !Boolean.TRUE.equals(analysis.consistency().cuttingThresholdMet())) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "CONSISTENCY_NOT_QUALIFIED",
                    "切割阶段最低两两一致率必须严格超过 0.80");
        }
        AdjudicationResultView result = readResult(record);
        validateFinalResult(record.getStage(), result, context, analysis);
        AdjudicationAssembler.AssemblyResult assembly = AdjudicationAssembler.assemble(
                record.getStage(),
                result,
                analysis.priorSnapshot(),
                analysis.submissions(),
                record.getBaseVersionId());
        LocalDateTime now = LocalDateTime.now();
        List<SourceMappingView> priorMappings = priorMappings(record, analysis);
        List<SourceMappingView> allMappings = new ArrayList<>(priorMappings);
        allMappings.addAll(assembly.currentStageMappings());

        insertSourceMappings(record.getId(), allMappings, now);
        annotationVersionAdoption.markAdjudicated(
                record.getTaskId(), record.getDocId(), record.getStage(), assembly.adoptedVersionIds());
        int updated = adjudicationVersionRepository.update(
                null,
                Wrappers.<AdjudicationVersion>lambdaUpdate()
                        .eq(AdjudicationVersion::getId, record.getId())
                        .eq(AdjudicationVersion::getStatus, STATUS_DRAFT)
                        .set(AdjudicationVersion::getStatus, STATUS_CONFIRMED)
                        .set(AdjudicationVersion::getSnapshotJson, writeJson(assembly.snapshot()))
                        .set(AdjudicationVersion::getConfirmedAt, now)
                        .set(AdjudicationVersion::getFinishedAt, now)
                        .set(AdjudicationVersion::getUpdatedAt, now));
        if (updated == 0) {
            throw stageConflict("裁定记录状态已变化");
        }
        if (!taskStageGateway.completeAdjudication(context, now)) {
            throw stageConflict("当前阶段已不可确认");
        }
        String nextStage = switch (record.getStage()) {
            case "cutting" -> "element";
            case "element" -> "relation";
            default -> "completed";
        };
        AdjudicationConfirmResponse response = new AdjudicationConfirmResponse(
                record.getId(), record.getId(), STATUS_CONFIRMED, nextStage, now.toString());
        idempotencyService.save(currentUser.id(), operation, requestId, response, now);
        return response;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AdjudicationActionResponse reject(
            String adjudicationId, AdjudicationRejectRequest request, CurrentUser currentUser) {
        requireOrdinary(currentUser);
        if (request == null) {
            request = new AdjudicationRejectRequest();
        }
        if (request.hasUnknownFields()) {
            throw validation("打回请求包含未知字段");
        }
        AdjudicationVersion record = requireRecord(adjudicationId);
        TaskParticipation participation = taskStageGateway.getTaskParticipation(record.getTaskId());
        requireCurrentAuthority(record, currentUser, participation);
        requireDraftStatus(record);
        TaskStageContext context = taskStageGateway.getStageContext(
                record.getTaskId(), record.getDocId(), record.getStage(), true);
        record = requireRecord(adjudicationId);
        requireCurrentAuthority(record, currentUser, context.task());
        requireDraftStatus(record);
        if (!STAGE_ADJUDICATING.equals(context.stageStatus())) {
            throw stageConflict("当前阶段不在裁定中");
        }
        Analysis analysis = analyze(context);
        List<AdjudicationCommentRequest> comments = request.getComments() == null
                ? List.of() : request.getComments();
        validateComments(record, analysis, comments);

        LocalDateTime now = LocalDateTime.now();
        List<String> commentIds = new ArrayList<>();
        for (AdjudicationCommentRequest comment : comments) {
            AdjudicationComment row = new AdjudicationComment();
            row.setId(newId());
            row.setAdjudicationId(record.getId());
            row.setTargetType(comment.getTargetType());
            row.setTargetRef(comment.getTargetRef());
            row.setCommentText(comment.getText().trim());
            row.setAuthorId(currentUser.id());
            row.setCreatedAt(now);
            commentRepository.insert(row);
            commentIds.add(row.getId());
        }
        int updated = adjudicationVersionRepository.update(
                null,
                Wrappers.<AdjudicationVersion>lambdaUpdate()
                        .eq(AdjudicationVersion::getId, record.getId())
                        .eq(AdjudicationVersion::getStatus, STATUS_DRAFT)
                        .set(AdjudicationVersion::getStatus, STATUS_REJECTED)
                        .set(AdjudicationVersion::getResultJson, null)
                        .set(AdjudicationVersion::getSelectionsJson, null)
                        .set(AdjudicationVersion::getEditsJson, null)
                        .set(AdjudicationVersion::getFinishedAt, now)
                        .set(AdjudicationVersion::getUpdatedAt, now));
        if (updated == 0) {
            throw stageConflict("裁定记录状态已变化");
        }
        if (!taskStageGateway.reopenAdjudication(
                context.stageRowId(), context.adjudicationRound(), now)) {
            throw stageConflict("当前阶段已不可打回");
        }
        return new AdjudicationActionResponse(
                record.getId(), STATUS_REJECTED, STAGE_ANNOTATING, now.toString(),
                null, null, commentIds);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AdjudicationActionResponse cancel(String adjudicationId, CurrentUser currentUser) {
        requireOrdinary(currentUser);
        AdjudicationVersion record = requireRecord(adjudicationId);
        TaskParticipation participation = taskStageGateway.getTaskParticipation(record.getTaskId());
        requireCurrentAuthority(record, currentUser, participation);
        requireDraftStatus(record);
        TaskStageContext context = taskStageGateway.getStageContext(
                record.getTaskId(), record.getDocId(), record.getStage(), true);
        record = requireRecord(adjudicationId);
        requireCurrentAuthority(record, currentUser, context.task());
        requireDraftStatus(record);
        if (!STAGE_ADJUDICATING.equals(context.stageStatus())) {
            throw stageConflict("当前阶段不在裁定中");
        }
        LocalDateTime now = LocalDateTime.now();
        int updated = adjudicationVersionRepository.update(
                null,
                Wrappers.<AdjudicationVersion>lambdaUpdate()
                        .eq(AdjudicationVersion::getId, record.getId())
                        .eq(AdjudicationVersion::getStatus, STATUS_DRAFT)
                        .set(AdjudicationVersion::getStatus, STATUS_CANCELLED)
                        .set(AdjudicationVersion::getResultJson, null)
                        .set(AdjudicationVersion::getSelectionsJson, null)
                        .set(AdjudicationVersion::getEditsJson, null)
                        .set(AdjudicationVersion::getFinishedAt, now)
                        .set(AdjudicationVersion::getUpdatedAt, now));
        if (updated == 0) {
            throw stageConflict("裁定记录状态已变化");
        }
        if (!taskStageGateway.reopenAdjudication(
                context.stageRowId(), context.adjudicationRound(), now)) {
            throw stageConflict("当前阶段已不可取消");
        }
        return new AdjudicationActionResponse(
                record.getId(), STATUS_CANCELLED, STAGE_ANNOTATING, now.toString(),
                null, null, List.of());
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AdjudicationActionResponse transfer(
            String adjudicationId, AdjudicationTransferRequest request, CurrentUser currentUser) {
        requireOrdinary(currentUser);
        if (request == null || request.hasUnknownFields()) {
            throw validation("专家移交请求包含未知字段");
        }
        requireText(request.getExpertId(), "expertId");
        AdjudicationVersion record = requireRecord(adjudicationId);
        TaskParticipation participation = taskStageGateway.getTaskParticipation(record.getTaskId());
        requireOriginalAuthority(record, currentUser, participation);
        if (record.getTransferredExpertId() != null) {
            throw stageConflict("该裁定已移交专家");
        }
        requireDraftStatus(record);
        if (!participation.expertIds().contains(request.getExpertId())) {
            throw validation("目标专家不属于当前任务");
        }
        TaskStageContext context = taskStageGateway.getStageContext(
                record.getTaskId(), record.getDocId(), record.getStage(), true);
        record = requireRecord(adjudicationId);
        requireOriginalAuthority(record, currentUser, context.task());
        if (record.getTransferredExpertId() != null) {
            throw stageConflict("该裁定已移交专家");
        }
        requireDraftStatus(record);
        if (!STAGE_ADJUDICATING.equals(context.stageStatus())) {
            throw stageConflict("当前阶段不在裁定中");
        }
        LocalDateTime now = LocalDateTime.now();
        int updated = adjudicationVersionRepository.update(
                null,
                Wrappers.<AdjudicationVersion>lambdaUpdate()
                        .eq(AdjudicationVersion::getId, record.getId())
                        .eq(AdjudicationVersion::getStatus, STATUS_DRAFT)
                        .set(AdjudicationVersion::getTransferredExpertId, request.getExpertId())
                        .set(AdjudicationVersion::getTransferredAt, now)
                        .set(AdjudicationVersion::getUpdatedAt, now));
        if (updated == 0) {
            throw stageConflict("裁定记录状态已变化");
        }
        return new AdjudicationActionResponse(
                record.getId(), STATUS_DRAFT, STAGE_ADJUDICATING, null,
                request.getExpertId(), now.toString(), List.of());
    }

    @Transactional(readOnly = true)
    public AdjudicationCommentsResponse comments(
            String adjudicationId, CurrentUser currentUser) {
        requireOrdinary(currentUser);
        AdjudicationVersion record = requireRecord(adjudicationId);
        TaskParticipation participation = taskStageGateway.getTaskParticipation(record.getTaskId());
        boolean authority = currentUser.id().equals(record.getAdjudicatorId())
                || currentUser.id().equals(record.getTransferredExpertId());
        if (!authority) {
            if (!STATUS_REJECTED.equals(record.getStatus())
                    || !participation.isAnnotator(currentUser.id())) {
                throw forbidden("仅当前裁定者或被该裁定打回的标注员可查看批注");
            }
            TaskStageContext stageContext = taskStageGateway.getStageContext(
                    record.getTaskId(), record.getDocId(), record.getStage(), false, false);
            if (STAGE_COMPLETED.equals(stageContext.stageStatus())) {
                throw forbidden("阶段已确认采纳，标注员不可再查看历史裁定批注");
            }
        }
        List<AdjudicationComment> rows = commentRepository.selectList(
                Wrappers.<AdjudicationComment>lambdaQuery()
                        .eq(AdjudicationComment::getAdjudicationId, adjudicationId)
                        .orderByAsc(AdjudicationComment::getCreatedAt)
                        .orderByAsc(AdjudicationComment::getId));
        Map<String, String> names = userNames(rows.stream()
                .map(AdjudicationComment::getAuthorId).collect(java.util.stream.Collectors.toSet()));
        List<AdjudicationCommentView> views = rows.stream()
                .map(row -> new AdjudicationCommentView(
                        row.getId(),
                        row.getTargetType(),
                        row.getTargetRef(),
                        row.getCommentText(),
                        row.getAuthorId(),
                        names.getOrDefault(row.getAuthorId(), row.getAuthorId()),
                        time(row.getCreatedAt())))
                .toList();
        return new AdjudicationCommentsResponse(adjudicationId, views);
    }

    private AdjudicationDetailView detail(
            AdjudicationVersion record, TaskStageContext context, Analysis analysis) {
        AdjudicationResultView result = STATUS_DRAFT.equals(record.getStatus())
                || STATUS_CONFIRMED.equals(record.getStatus()) ? readResult(record) : null;
        StageSnapshot preview = null;
        if (STATUS_CONFIRMED.equals(record.getStatus())) {
            preview = readSnapshot(record.getSnapshotJson());
        } else if (result != null) {
            preview = AdjudicationAssembler.assemble(
                    record.getStage(), result, analysis.priorSnapshot(),
                    analysis.submissions(), record.getBaseVersionId()).snapshot();
        }
        List<SourceMappingView> mappings = STATUS_CONFIRMED.equals(record.getStatus())
                ? sourceMappings(record.getId()) : List.of();
        Set<String> ids = new LinkedHashSet<>();
        ids.add(record.getAdjudicatorId());
        if (record.getTransferredExpertId() != null) {
            ids.add(record.getTransferredExpertId());
        }
        ids.addAll(context.task().expertIds());
        Map<String, String> names = userNames(ids);
        List<AdjudicationExpertView> experts = context.task().expertIds().stream()
                .map(id -> new AdjudicationExpertView(id, names.getOrDefault(id, id)))
                .toList();
        return new AdjudicationDetailView(
                record.getId(),
                record.getTaskId(),
                record.getDocId(),
                new WorkbenchDocument(context.docId(), context.docName(), context.fullText(),
                        context.reasoningStart(), context.reasoningEnd()),
                record.getStage(),
                record.getStatus(),
                context.stageStatus(),
                record.getBaseVersionId(),
                record.getAdjudicatorId(),
                names.getOrDefault(record.getAdjudicatorId(), record.getAdjudicatorId()),
                experts,
                record.getTransferredExpertId(),
                record.getTransferredExpertId() == null ? null
                        : names.getOrDefault(record.getTransferredExpertId(), record.getTransferredExpertId()),
                time(record.getTransferredAt()),
                time(record.getStartedAt()),
                time(record.getFinishedAt()),
                time(record.getConfirmedAt()),
                analysis.submissions(),
                analysis.consistency(),
                analysis.cuttingDiffs(),
                analysis.elementDiffs(),
                analysis.relationDiffs(),
                result,
                parseJson(record.getSelectionsJson()),
                parseJson(record.getEditsJson()),
                preview,
                mappings);
    }

    private Analysis analyze(TaskStageContext context) {
        StageSnapshot prior = null;
        AdjudicationVersion priorRecord = null;
        List<StageElement> baseElements = List.of();
        if (AdjudicationRules.STAGE_ELEMENT.equals(context.stage())
                || AdjudicationRules.STAGE_RELATION.equals(context.stage())) {
            String previousStage = AdjudicationRules.STAGE_RELATION.equals(context.stage())
                    ? AdjudicationRules.STAGE_ELEMENT : AdjudicationRules.STAGE_CUTTING;
            priorRecord = findConfirmed(context.task().taskId(), context.docId(), previousStage);
            if (priorRecord == null) {
                throw stageConflict("上一阶段的统一版本尚未确认");
            }
            prior = readSnapshot(priorRecord.getSnapshotJson());
            baseElements = AdjudicationRules.STAGE_ELEMENT.equals(context.stage())
                    ? elementsFromCutting(prior.cuttingUnits())
                    : prior.elements().stream()
                            .sorted(Comparator.comparingInt(StageElement::seq)).toList();
        }
        List<SubmittedAnnotationView> raw = submittedAnnotationQuery.findCurrentSubmissions(
                context.task().taskId(), context.docId(), context.stage());
        Set<String> authorIds = raw.stream().map(SubmittedAnnotationView::authorId)
                .collect(java.util.stream.Collectors.toSet());
        Map<String, String> names = userNames(authorIds);
        List<AdjudicationSubmissionView> submissions = new ArrayList<>();
        for (SubmittedAnnotationView submission : raw) {
            submissions.add(toView(context.stage(), submission,
                    names.getOrDefault(submission.authorId(), submission.authorId()), baseElements));
        }
        ConsistencySummaryView consistency = AdjudicationRules.consistency(
                context.stage(), submissions, baseElements);
        List<CuttingBoundaryDiffView> cuttingDiffs = AdjudicationRules.STAGE_CUTTING.equals(context.stage())
                ? AdjudicationRules.cuttingDiffItems(submissions) : List.of();
        List<ElementDiffView> elementDiffs = AdjudicationRules.STAGE_ELEMENT.equals(context.stage())
                ? AdjudicationRules.elementDiffItems(submissions, baseElements) : List.of();
        List<RelationDiffView> relationDiffs = AdjudicationRules.STAGE_RELATION.equals(context.stage())
                ? AdjudicationRules.relationDiffItems(submissions, baseElements) : List.of();
        return new Analysis(
                submissions, consistency, cuttingDiffs, elementDiffs, relationDiffs,
                prior, priorRecord, baseElements);
    }

    private AdjudicationSubmissionView toView(
            String stage,
            SubmittedAnnotationView submission,
            String authorName,
            List<StageElement> baseElements) {
        try {
            return switch (stage) {
                case AdjudicationRules.STAGE_CUTTING -> {
                    SubmittedCuttingContent content = objectMapper.readValue(
                            submission.contentJson(), SubmittedCuttingContent.class);
                    List<StageCuttingUnit> units = content.units() == null ? List.of()
                            : content.units().stream()
                                    .sorted(Comparator.comparingInt(StageCuttingUnit::seq)).toList();
                    yield new AdjudicationSubmissionView(
                            submission.versionId(), submission.authorId(), authorName,
                            time(submission.submittedAt()), stage, units, null, null, null);
                }
                case AdjudicationRules.STAGE_ELEMENT -> {
                    SubmittedElementContent content = objectMapper.readValue(
                            submission.contentJson(), SubmittedElementContent.class);
                    yield new AdjudicationSubmissionView(
                            submission.versionId(), submission.authorId(), authorName,
                            time(submission.submittedAt()), stage, null,
                            orderElements(content.elements(), baseElements), null, null);
                }
                case AdjudicationRules.STAGE_RELATION -> {
                    SubmittedRelationContent content = objectMapper.readValue(
                            submission.contentJson(), SubmittedRelationContent.class);
                    yield new AdjudicationSubmissionView(
                            submission.versionId(), submission.authorId(), authorName,
                            time(submission.submittedAt()), stage, null, null,
                            content.relations() == null ? List.of() : content.relations(),
                            content.layout());
                }
                default -> throw new IllegalStateException("未知阶段：" + stage);
            };
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("标注提交内容无法解析", exception);
        }
    }

    private static List<ElementAssignment> orderElements(
            List<ElementAssignment> values, List<StageElement> baseElements) {
        if (values == null) {
            return List.of();
        }
        if (baseElements == null || baseElements.isEmpty()) {
            return values;
        }
        Map<String, ElementAssignment> byKey = new HashMap<>();
        for (ElementAssignment value : values) {
            byKey.put(value.key(), value);
        }
        List<ElementAssignment> ordered = new ArrayList<>();
        for (StageElement base : baseElements.stream()
                .sorted(Comparator.comparingInt(StageElement::seq)).toList()) {
            ElementAssignment value = byKey.get(base.key());
            if (value != null) {
                ordered.add(value);
            }
        }
        return ordered;
    }

    private AdjudicationResultView sanitizeDraftResult(
            String stage,
            AdjudicationResultRequest request,
            TaskStageContext context,
            Analysis analysis) {
        if (request == null) {
            throw validation("result 不能为空");
        }
        String resultPath = "result";
        requireNoUnknownResultFields(request, stage);
        return switch (stage) {
            case AdjudicationRules.STAGE_CUTTING -> {
                if (request.getUnits() == null || request.getUnits().isEmpty()) {
                    throw validation("切割结果 units 不能为空");
                }
                rejectPresent(request.getElements(), "elements", stage);
                rejectPresent(request.getRelations(), "relations", stage);
                if (request.getLayout() != null) {
                    throw validation("切割结果不能包含 layout");
                }
                List<CuttingUnitRange> ranges = new ArrayList<>();
                List<AdjudicationCuttingUnit> units = new ArrayList<>();
                for (AdjudicationResultRequest.Unit unit : request.getUnits()) {
                    if (unit == null || unit.hasUnknownFields()) {
                        throw validation("切割单元不能为空或包含未知字段");
                    }
                    if (unit.getStart() == null || unit.getEnd() == null) {
                        throw validation("切割单元缺少 start 或 end");
                    }
                    ranges.add(new CuttingUnitRange(unit.getStart(), unit.getEnd()));
                    units.add(new AdjudicationCuttingUnit(unit.getStart(), unit.getEnd()));
                }
                try {
                    CuttingValidator.validateDraft(
                            ranges, context.fullText().length(),
                            context.reasoningStart(), context.reasoningEnd());
                } catch (CuttingValidationException exception) {
                    throw validation(exception.getMessage());
                }
                yield new AdjudicationResultView(units, null, null, null);
            }
            case AdjudicationRules.STAGE_ELEMENT -> {
                rejectPresent(request.getUnits(), "units", stage);
                rejectPresent(request.getRelations(), "relations", stage);
                if (request.getLayout() != null) {
                    throw validation("要素结果不能包含 layout");
                }
                if (request.getElements() == null) {
                    throw validation("要素结果 elements 不能为空");
                }
                List<ElementAssignment> assignments = new ArrayList<>();
                for (AdjudicationResultRequest.Element element : request.getElements()) {
                    if (element == null || element.hasUnknownFields()) {
                        throw validation("要素不能为空或包含边界、顺序等未知字段");
                    }
                    assignments.add(new ElementAssignment(
                            element.getKey(), element.getPrimaryTag(), element.getSubType()));
                }
                List<StageElement> baseElements = analysis.baseElements();
                try {
                    List<ElementAssignment> ordered = ElementValidator.validateDraft(
                            assignments, baseElements, guideTags(context));
                    yield new AdjudicationResultView(null, ordered, null, null);
                } catch (AnnotationRuleException exception) {
                    throw validation(exception.getMessage());
                }
            }
            case AdjudicationRules.STAGE_RELATION -> {
                rejectPresent(request.getUnits(), "units", stage);
                rejectPresent(request.getElements(), "elements", stage);
                if (request.getRelations() == null) {
                    throw validation("关系结果 relations 不能为空");
                }
                List<AnnotationRelation> relations = new ArrayList<>();
                for (AdjudicationResultRequest.Relation relation : request.getRelations()) {
                    if (relation == null || relation.hasUnknownFields()) {
                        throw validation("关系不能为空或包含未知字段");
                    }
                    List<AnnotationRelationOperand> operands = new ArrayList<>();
                    if (relation.getOperands() != null) {
                        for (AdjudicationResultRequest.Operand operand : relation.getOperands()) {
                            if (operand == null || operand.hasUnknownFields()) {
                                throw validation("关系操作数不能为空或包含未知字段");
                            }
                            operands.add(new AnnotationRelationOperand(operand.getKind(), operand.getKey()));
                        }
                    }
                    relations.add(new AnnotationRelation(relation.getKey(), relation.getKind(), operands));
                }
                try {
                    AnnotationRelationRules.validate(
                            relations, analysis.baseElements().stream().map(StageElement::key).toList());
                } catch (AnnotationRuleException exception) {
                    throw validation(exception.getMessage());
                }
                yield new AdjudicationResultView(null, null, relations,
                        request.getLayout() == null || request.getLayout().isNull()
                                ? null : request.getLayout());
            }
            default -> throw stageConflict("不支持的裁定阶段");
        };
    }

    private void validateFinalResult(
            String stage,
            AdjudicationResultView result,
            TaskStageContext context,
            Analysis analysis) {
        if (result == null) {
            throw validation("尚未保存裁定结果");
        }
        if (AdjudicationRules.STAGE_CUTTING.equals(stage)) {
            if (result.units() == null || result.units().isEmpty()) {
                throw validation("切割结果 units 不能为空");
            }
            List<CuttingUnitRange> ranges = result.units().stream()
                    .map(unit -> new CuttingUnitRange(unit.start(), unit.end())).toList();
            try {
                CuttingValidator.validateSubmit(
                        ranges, context.fullText().length(),
                        context.reasoningStart(), context.reasoningEnd());
            } catch (CuttingValidationException exception) {
                throw validation(exception.getMessage());
            }
            return;
        }
        if (AdjudicationRules.STAGE_ELEMENT.equals(stage)) {
            if (result.elements() == null) {
                throw validation("要素结果 elements 不能为空");
            }
            try {
                ElementValidator.validateSubmit(
                        result.elements(), analysis.baseElements(), guideTags(context));
            } catch (AnnotationRuleException exception) {
                throw validation(exception.getMessage());
            }
            return;
        }
        if (AdjudicationRules.STAGE_RELATION.equals(stage)) {
            try {
                AnnotationRelationRules.validate(
                        result.relations() == null ? List.of() : result.relations(),
                        analysis.baseElements().stream().map(StageElement::key).toList());
            } catch (AnnotationRuleException exception) {
                throw validation(exception.getMessage());
            }
        }
    }

    private boolean updateDraftResult(
            String recordId,
            AdjudicationResultView result,
            AdjudicationDraftRequest request,
            LocalDateTime now) {
        var update = Wrappers.<AdjudicationVersion>lambdaUpdate()
                .eq(AdjudicationVersion::getId, recordId)
                .eq(AdjudicationVersion::getStatus, STATUS_DRAFT)
                .set(AdjudicationVersion::getResultJson, writeJson(result))
                .set(AdjudicationVersion::getUpdatedAt, now);
        if (request.getSelections() != null) {
            update.set(AdjudicationVersion::getSelectionsJson, writeJson(request.getSelections()));
        }
        if (request.getEdits() != null) {
            update.set(AdjudicationVersion::getEditsJson, writeJson(request.getEdits()));
        }
        return adjudicationVersionRepository.update(null, update) > 0;
    }

    private void validateComments(
            AdjudicationVersion record, Analysis analysis, List<AdjudicationCommentRequest> comments) {
        for (AdjudicationCommentRequest comment : comments) {
            if (comment == null || comment.hasUnknownFields()) {
                throw validation("批注不能为空或包含未知字段");
            }
            String targetType = comment.getTargetType();
            if (targetType == null || !Set.of("version", "diffItem", "element", "relation", "unit")
                    .contains(targetType)) {
                throw validation("批注目标类型必须为 version、diffItem、element、relation 或 unit");
            }
            if (comment.getTargetRef() == null || comment.getTargetRef().isBlank()
                    || comment.getTargetRef().length() > 160) {
                throw validation("批注目标引用不能为空且不能超过 160 个字符");
            }
            if (comment.getText() == null || comment.getText().isBlank()
                    || comment.getText().length() > 2000) {
                throw validation("批注内容不能为空且不能超过 2000 个字符");
            }
            AdjudicationResultView result = readResult(record);
            Set<String> candidates = switch (targetType) {
                case "version" -> analysis.submissions().stream()
                        .map(AdjudicationSubmissionView::versionId)
                        .collect(java.util.stream.Collectors.toSet());
                case "diffItem" -> diffIds(analysis);
                case "element" -> analysis.baseElements().stream().map(StageElement::key)
                        .collect(java.util.stream.Collectors.toSet());
                case "relation" -> relationKeys(analysis, result);
                case "unit" -> unitKeys(analysis, result);
                default -> Set.of();
            };
            if (!candidates.contains(comment.getTargetRef())) {
                throw validation("批注目标引用不属于当前裁定内容：" + comment.getTargetRef());
            }
        }
    }

    private Set<String> diffIds(Analysis analysis) {
        Set<String> ids = new LinkedHashSet<>();
        analysis.cuttingDiffs().forEach(diff -> ids.add(diff.id()));
        analysis.elementDiffs().forEach(diff -> ids.add(diff.id()));
        analysis.relationDiffs().forEach(diff -> ids.add(diff.id()));
        return ids;
    }

    private Set<String> relationKeys(Analysis analysis, AdjudicationResultView result) {
        Set<String> keys = new LinkedHashSet<>();
        for (AdjudicationSubmissionView submission : analysis.submissions()) {
            if (submission.relations() != null) {
                submission.relations().forEach(relation -> keys.add(relation.key()));
            }
        }
        if (result != null && result.relations() != null) {
            result.relations().forEach(relation -> keys.add(relation.key()));
        }
        return keys;
    }

    private Set<String> unitKeys(Analysis analysis, AdjudicationResultView result) {
        Set<String> keys = new LinkedHashSet<>();
        if (analysis.priorSnapshot() != null) {
            analysis.priorSnapshot().cuttingUnits().forEach(unit -> keys.add(unit.key()));
        }
        for (AdjudicationSubmissionView submission : analysis.submissions()) {
            if (submission.units() != null) {
                submission.units().forEach(unit -> keys.add(unit.key()));
            }
        }
        return keys;
    }

    /**
     * 前一阶段的对象来源随快照继承：直接复制上一已确认裁定版本的来源映射，保留其原始
     * 继承/来源版本/裁定者编辑来源；当前阶段对象再由拼装结果推导。
     */
    private List<SourceMappingView> priorMappings(
            AdjudicationVersion record, Analysis analysis) {
        if (analysis.priorRecord() == null) {
            return List.of();
        }
        return sourceMappings(analysis.priorRecord().getId());
    }

    private void insertSourceMappings(
            String versionId, List<SourceMappingView> mappings, LocalDateTime now) {
        for (SourceMappingView mapping : mappings) {
            SourceMapping row = new SourceMapping();
            row.setId(newId());
            row.setVersionId(versionId);
            row.setObjectRef(mapping.objectRef());
            row.setSourceType(mapping.sourceType());
            row.setSourceVersionId(mapping.sourceVersionId());
            row.setCreatedAt(now);
            sourceMappingRepository.insert(row);
        }
    }

    private List<SourceMappingView> sourceMappings(String versionId) {
        return sourceMappingRepository.selectList(
                        Wrappers.<SourceMapping>lambdaQuery()
                                .eq(SourceMapping::getVersionId, versionId)
                                .orderByAsc(SourceMapping::getObjectRef))
                .stream()
                .map(row -> new SourceMappingView(
                        row.getObjectRef(), row.getSourceType(), row.getSourceVersionId()))
                .toList();
    }

    private AdjudicationResultView readResult(AdjudicationVersion record) {
        if (record.getResultJson() == null || record.getResultJson().isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(record.getResultJson(), AdjudicationResultView.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("裁定结果无法解析", exception);
        }
    }

    private StageSnapshot readSnapshot(String snapshotJson) {
        if (snapshotJson == null || snapshotJson.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(snapshotJson, StageSnapshot.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("统一快照无法解析", exception);
        }
    }

    private List<String> guideTags(TaskStageContext context) {
        return context.task().guideId() == null ? List.of()
                : guideService.getGuide(context.task().guideId()).tags();
    }

    private static List<StageElement> elementsFromCutting(List<StageCuttingUnit> units) {
        return units.stream()
                .sorted(Comparator.comparingInt(StageCuttingUnit::seq))
                .map(unit -> new StageElement(
                        unit.key(), unit.seq(), unit.start(), unit.end(), null, null))
                .toList();
    }

    private AdjudicationVersion findConfirmed(String taskId, String docId, String stage) {
        return adjudicationVersionRepository.selectOne(
                Wrappers.<AdjudicationVersion>lambdaQuery()
                        .eq(AdjudicationVersion::getTaskId, taskId)
                        .eq(AdjudicationVersion::getDocId, docId)
                        .eq(AdjudicationVersion::getStage, stage)
                        .eq(AdjudicationVersion::getStatus, STATUS_CONFIRMED)
                        .orderByDesc(AdjudicationVersion::getConfirmedAt)
                        .last("LIMIT 1"));
    }

    private AdjudicationVersion findActiveDraft(String taskId, String docId, String stage) {
        List<AdjudicationVersion> drafts = adjudicationVersionRepository.selectList(
                Wrappers.<AdjudicationVersion>lambdaQuery()
                        .eq(AdjudicationVersion::getTaskId, taskId)
                        .eq(AdjudicationVersion::getDocId, docId)
                        .eq(AdjudicationVersion::getStage, stage)
                        .eq(AdjudicationVersion::getStatus, STATUS_DRAFT)
                        .orderByDesc(AdjudicationVersion::getStartedAt));
        return drafts.isEmpty() ? null : drafts.get(0);
    }

    private AdjudicationVersion requireRecord(String id) {
        AdjudicationVersion record = adjudicationVersionRepository.selectById(id);
        if (record == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "裁定记录不存在");
        }
        return record;
    }

    private String chooseBase(String stage, String requested, Analysis analysis) {
        if (requested != null && !requested.isBlank()) {
            if (findSubmission(analysis.submissions(), requested) == null) {
                throw validation("baseVersionId 必须是当前阶段的提交版本");
            }
            return requested;
        }
        String base = AdjudicationRules.defaultBaseVersionId(
                stage, analysis.submissions(), analysis.consistency());
        if (base == null) {
            throw noSubmissions();
        }
        return base;
    }

    private static AdjudicationSubmissionView findSubmission(
            List<AdjudicationSubmissionView> submissions, String versionId) {
        if (versionId == null) {
            return null;
        }
        return submissions.stream().filter(submission -> versionId.equals(submission.versionId()))
                .findFirst().orElse(null);
    }

    private void rejectPresent(Object value, String field, String stage) {
        if (value != null) {
            throw validation("当前裁定阶段不能包含 result." + field);
        }
    }

    private void requireNoUnknownResultFields(AdjudicationResultRequest request, String stage) {
        if (request.hasUnknownFields()) {
            throw validation("裁定结果包含未知字段");
        }
    }

    private static void requireStage(String stage) {
        if (!AdjudicationRules.STAGE_CUTTING.equals(stage)
                && !AdjudicationRules.STAGE_ELEMENT.equals(stage)
                && !AdjudicationRules.STAGE_RELATION.equals(stage)) {
            throw new ApiException(HttpStatus.CONFLICT, "STAGE_MISMATCH", "不支持的裁定阶段");
        }
    }

    private void requireDraftStatus(AdjudicationVersion record) {
        if (STATUS_CONFIRMED.equals(record.getStatus())) {
            throw alreadyConfirmed(record.getId());
        }
        if (!STATUS_DRAFT.equals(record.getStatus())) {
            throw stageConflict("裁定记录已结束");
        }
    }

    private void requireOriginalAdjudicator(TaskParticipation participation, CurrentUser currentUser) {
        if (!participation.isAdjudicator(currentUser.id())) {
            throw forbidden("仅任务配置的裁定者可开始或查看待裁定数据");
        }
    }

    private void requireReadAuthority(AdjudicationVersion record, CurrentUser currentUser) {
        if (!currentUser.id().equals(record.getAdjudicatorId())
                && !currentUser.id().equals(record.getTransferredExpertId())) {
            throw forbidden("无权查看该裁定记录");
        }
    }

    private void requireOriginalAuthority(
            AdjudicationVersion record, CurrentUser currentUser, TaskParticipation participation) {
        if (!currentUser.id().equals(record.getAdjudicatorId())
                || !participation.isAdjudicator(currentUser.id())) {
            throw forbidden("仅原裁定者可执行该操作");
        }
    }

    private void requireCurrentAuthority(
            AdjudicationVersion record, CurrentUser currentUser, TaskParticipation participation) {
        if (record.getTransferredExpertId() != null) {
            if (!currentUser.id().equals(record.getTransferredExpertId())
                    || !participation.isExpert(currentUser.id())) {
                throw forbidden("该裁定已移交专家，请由专家继续");
            }
            return;
        }
        if (!currentUser.id().equals(record.getAdjudicatorId())
                || !participation.isAdjudicator(currentUser.id())) {
            throw forbidden("当前用户没有该裁定的操作权");
        }
    }

    private static void requireOrdinary(CurrentUser currentUser) {
        if (currentUser == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "请先登录");
        }
        if (currentUser.isAdmin() || !"normal".equals(currentUser.accountType())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "仅普通用户可访问裁定功能");
        }
    }

    private static String requireRequestId(String requestId) {
        if (requestId == null || requestId.isBlank() || requestId.length() > 128) {
            throw validation("requestId 必须为 1 到 128 个字符");
        }
        return requestId;
    }

    private static void requireText(String value, String field) {
        if (value == null || value.isBlank()) {
            throw validation(field + " 不能为空");
        }
    }

    private Map<String, String> userNames(Set<String> ids) {
        Set<String> filtered = ids.stream().filter(Objects::nonNull).collect(java.util.stream.Collectors.toSet());
        Map<String, AssignableUser> users = filtered.isEmpty()
                ? Map.of() : userQueryService.findNormalUsersByIds(filtered);
        Map<String, String> result = new HashMap<>();
        for (String id : filtered) {
            AssignableUser user = users.get(id);
            if (user == null) {
                result.put(id, id);
            } else if (user.displayName() != null && !user.displayName().isBlank()) {
                result.put(id, user.displayName());
            } else if (user.username() != null && !user.username().isBlank()) {
                result.put(id, user.username());
            } else {
                result.put(id, id);
            }
        }
        return result;
    }

    private static TaskStageContext withStage(
            TaskStageContext context, String status, boolean locked,
            LocalDateTime startedAt) {
        return new TaskStageContext(
                context.task(), context.docId(), context.docName(), context.fullText(),
                context.reasoningStart(), context.reasoningEnd(), context.stageRowId(),
                context.stage(), status, locked, context.adjudicationRound(), startedAt);
    }

    private static String newId() {
        return UlidCreator.getUlid().toString().toUpperCase();
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("内容无法序列化", exception);
        }
    }

    private JsonNode parseJson(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readTree(value);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("JSON 字段无法解析", exception);
        }
    }

    private static String time(LocalDateTime value) {
        return value == null ? null : value.toString();
    }

    private static ApiException validation(String message) {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", message);
    }

    private static ApiException forbidden(String message) {
        return new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", message);
    }

    private static ApiException stageConflict(String message) {
        return new ApiException(HttpStatus.CONFLICT, "STAGE_MISMATCH", message);
    }

    private static ApiException alreadyConfirmed(String adjudicationId) {
        return new ApiException(
                HttpStatus.CONFLICT,
                "ALREADY_CONFIRMED",
                "该裁定已确认采纳",
                Map.of("adjudicationId", adjudicationId, "adjudicationVersionId", adjudicationId));
    }

    private static ApiException noSubmissions() {
        return new ApiException(HttpStatus.CONFLICT, "STAGE_MISMATCH", "当前阶段没有可裁定提交");
    }

    private record Analysis(
            List<AdjudicationSubmissionView> submissions,
            ConsistencySummaryView consistency,
            List<CuttingBoundaryDiffView> cuttingDiffs,
            List<ElementDiffView> elementDiffs,
            List<RelationDiffView> relationDiffs,
            StageSnapshot priorSnapshot,
            AdjudicationVersion priorRecord,
            List<StageElement> baseElements) {
    }
}

package com.legalarg.annotator.modules.task.application;

import com.github.f4b6a3.ulid.UlidCreator;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.guide.application.GuideService;
import com.legalarg.annotator.modules.task.domain.TaskMemberRole;
import com.legalarg.annotator.modules.task.dto.CreateTaskDocument;
import com.legalarg.annotator.modules.task.dto.CreateTaskRequest;
import com.legalarg.annotator.modules.task.dto.CreateTaskResponse;
import com.legalarg.annotator.modules.task.dto.CreatedDocumentStage;
import com.legalarg.annotator.modules.task.entity.Document;
import com.legalarg.annotator.modules.task.entity.DocumentStage;
import com.legalarg.annotator.modules.task.entity.Task;
import com.legalarg.annotator.modules.task.entity.TaskMember;
import com.legalarg.annotator.modules.task.repository.DocumentRepository;
import com.legalarg.annotator.modules.task.repository.DocumentStageRepository;
import com.legalarg.annotator.modules.task.repository.TaskMemberRepository;
import com.legalarg.annotator.modules.task.repository.TaskRepository;
import com.legalarg.annotator.modules.user.application.UserQueryService;
import com.legalarg.annotator.modules.user.dto.AssignableUser;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 004 创建任务的应用服务：校验、原子写入与初始阶段状态。
 */
@Service
public class TaskService {

    private static final String ACCOUNT_NORMAL = "normal";
    private static final String TASK_STATUS_IN_PROGRESS = "in_progress";
    private static final String STAGE_CUTTING = "cutting";
    private static final String STAGE_STATUS_ANNOTATING = "annotating";

    private final TaskRepository taskRepository;
    private final TaskMemberRepository taskMemberRepository;
    private final DocumentRepository documentRepository;
    private final DocumentStageRepository documentStageRepository;
    private final UserQueryService userQueryService;
    private final GuideService guideService;

    public TaskService(
            TaskRepository taskRepository,
            TaskMemberRepository taskMemberRepository,
            DocumentRepository documentRepository,
            DocumentStageRepository documentStageRepository,
            UserQueryService userQueryService,
            GuideService guideService) {
        this.taskRepository = taskRepository;
        this.taskMemberRepository = taskMemberRepository;
        this.documentRepository = documentRepository;
        this.documentStageRepository = documentStageRepository;
        this.userQueryService = userQueryService;
        this.guideService = guideService;
    }

    @Transactional
    public CreateTaskResponse create(CreateTaskRequest request, CurrentUser currentUser) {
        requireOrdinaryCaller(currentUser);
        validateRequest(request);
        List<String> annotatorIds = distinctAnnotatorIds(request.annotatorIds());
        String expertId = normalizeOptionalId(request.expertId());
        List<String> allMemberIds = new ArrayList<>(annotatorIds);
        allMemberIds.add(request.adjudicatorId());
        if (expertId != null) {
            allMemberIds.add(expertId);
        }
        validateMembers(allMemberIds, annotatorIds, request.adjudicatorId(), expertId);
        validateGuide(request.guideId());

        LocalDateTime now = LocalDateTime.now();
        String taskId = UlidCreator.getUlid().toString().toUpperCase();
        Task task = new Task();
        task.setId(taskId);
        task.setName(request.name().trim());
        task.setCreatorId(currentUser.id());
        task.setGuideId(request.guideId());
        task.setStatus(TASK_STATUS_IN_PROGRESS);
        task.setCreatedAt(now);
        task.setUpdatedAt(now);
        taskRepository.insert(task);

        insertMember(taskId, currentUser.id(), TaskMemberRole.CREATOR, now);
        for (String annotatorId : annotatorIds) {
            insertMember(taskId, annotatorId, TaskMemberRole.ANNOTATOR, now);
        }
        insertMember(taskId, request.adjudicatorId(), TaskMemberRole.ADJUDICATOR, now);
        if (expertId != null) {
            insertMember(taskId, expertId, TaskMemberRole.EXPERT, now);
        }

        List<CreatedDocumentStage> createdDocuments = new ArrayList<>();
        int sortOrder = 0;
        for (CreateTaskDocument documentRequest : request.documents()) {
            String documentId = UlidCreator.getUlid().toString().toUpperCase();
            Document document = new Document();
            document.setId(documentId);
            document.setTaskId(taskId);
            document.setName(documentRequest.name().trim());
            document.setFullText(documentRequest.fullText());
            document.setReasoningStart(documentRequest.reasoningStart());
            document.setReasoningEnd(documentRequest.reasoningEnd());
            document.setSortOrder(sortOrder++);
            document.setCreatedAt(now);
            documentRepository.insert(document);

            DocumentStage stage = new DocumentStage();
            stage.setId(UlidCreator.getUlid().toString().toUpperCase());
            stage.setTaskId(taskId);
            stage.setDocId(documentId);
            stage.setStage(STAGE_CUTTING);
            stage.setStageStatus(STAGE_STATUS_ANNOTATING);
            stage.setStageLocked(false);
            stage.setCreatedAt(now);
            stage.setUpdatedAt(now);
            documentStageRepository.insert(stage);

            createdDocuments.add(new CreatedDocumentStage(
                    documentId, document.getName(), STAGE_CUTTING, STAGE_STATUS_ANNOTATING));
        }

        // 与任务写入同一事务：markUsed 失败会回滚整个任务创建（BR-08）。
        guideService.markUsed(request.guideId());

        List<String> warnings = new ArrayList<>();
        if (annotatorIds.contains(request.adjudicatorId())) {
            warnings.add("裁定者同时是本任务的标注员；系统允许该兼任，请确认后继续。");
        }
        return new CreateTaskResponse(taskId, task.getName(), TASK_STATUS_IN_PROGRESS, createdDocuments, warnings);
    }

    private void validateRequest(CreateTaskRequest request) {
        if (request == null) {
            throw validation("请求不能为空");
        }
        if (request.name() == null || request.name().isBlank()) {
            throw validation("任务名称不能为空");
        }
        if (request.name().trim().length() > 128) {
            throw validation("任务名称不能超过 128 个字符");
        }
        if (request.guideId() == null || request.guideId().isBlank()) {
            throw validation("请选择指南");
        }
        if (request.documents() == null || request.documents().isEmpty()) {
            throw validation("至少需要一份文书");
        }
        for (int i = 0; i < request.documents().size(); i++) {
            validateDocument(request.documents().get(i), i + 1);
        }
        if (request.annotatorIds() == null || request.annotatorIds().size() < 2) {
            throw validation("至少需要两名不同的标注员");
        }
        if (request.adjudicatorId() == null || request.adjudicatorId().isBlank()) {
            throw validation("请选择恰好一名裁定者");
        }
    }

    private void validateDocument(CreateTaskDocument document, int ordinal) {
        if (document == null) {
            throw validation("第 " + ordinal + " 份文书不能为空");
        }
        if (document.name() == null || document.name().isBlank()) {
            throw validation("第 " + ordinal + " 份文书名称不能为空");
        }
        if (document.name().trim().length() > 128) {
            throw validation("第 " + ordinal + " 份文书名称不能超过 128 个字符");
        }
        if (document.fullText() == null || document.fullText().isBlank()) {
            throw validation("第 " + ordinal + " 份文书全文不能为空");
        }
        if (document.reasoningStart() == null || document.reasoningEnd() == null) {
            throw validation("第 " + ordinal + " 份文书的裁判理由范围必须完整");
        }
        int start = document.reasoningStart();
        int end = document.reasoningEnd();
        if (start < 0 || start >= end || end > document.fullText().length()) {
            throw validation("第 " + ordinal + " 份文书的裁判理由范围非法");
        }
        if (document.fullText().substring(start, end).isBlank()) {
            throw validation("第 " + ordinal + " 份文书的裁判理由范围不能为空");
        }
    }

    private List<String> distinctAnnotatorIds(List<String> annotatorIds) {
        LinkedHashSet<String> distinct = new LinkedHashSet<>();
        for (String id : annotatorIds) {
            if (id == null || id.isBlank()) {
                throw validation("标注员不能包含空用户");
            }
            distinct.add(id);
        }
        if (distinct.size() < 2) {
            throw validation("至少需要两名不同的标注员");
        }
        return new ArrayList<>(distinct);
    }

    private void validateMembers(
            List<String> allMemberIds, List<String> annotatorIds, String adjudicatorId, String expertId) {
        Map<String, AssignableUser> users = userQueryService.findNormalUsersByIds(allMemberIds);
        for (String id : annotatorIds) {
            if (!users.containsKey(id)) {
                throw validation("标注员不存在或不可分配为任务成员");
            }
        }
        if (!users.containsKey(adjudicatorId)) {
            throw validation("裁定者不存在或不可分配为任务成员");
        }
        if (expertId != null) {
            AssignableUser expert = users.get(expertId);
            if (expert == null) {
                throw validation("专家不存在或不可分配为任务成员");
            }
            if (!expert.expertEligible()) {
                throw validation("所选专家不具备 expert 权限位");
            }
        }
    }

    private void validateGuide(String guideId) {
        try {
            guideService.getGuide(guideId);
        } catch (ApiException exception) {
            if (exception.getStatus() == HttpStatus.NOT_FOUND) {
                throw validation("所选指南不存在");
            }
            throw exception;
        }
    }

    private void insertMember(String taskId, String userId, TaskMemberRole role, LocalDateTime now) {
        TaskMember member = new TaskMember();
        member.setId(UlidCreator.getUlid().toString().toUpperCase());
        member.setTaskId(taskId);
        member.setUserId(userId);
        member.setRole(role.value());
        member.setCreatedAt(now);
        taskMemberRepository.insert(member);
    }

    private String normalizeOptionalId(String id) {
        return id == null || id.isBlank() ? null : id;
    }

    private void requireOrdinaryCaller(CurrentUser currentUser) {
        if (currentUser == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "请先登录");
        }
        if (currentUser.isAdmin()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "系统管理员不可创建任务");
        }
        if (!ACCOUNT_NORMAL.equals(currentUser.accountType())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "只有普通用户可创建任务");
        }
    }

    private static ApiException validation(String message) {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", message);
    }
}

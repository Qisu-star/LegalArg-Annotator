package com.legalarg.annotator.modules.task.application;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.github.f4b6a3.ulid.UlidCreator;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.modules.task.dto.TaskDocumentView;
import com.legalarg.annotator.modules.task.dto.TaskParticipation;
import com.legalarg.annotator.modules.task.dto.TaskStageAccess;
import com.legalarg.annotator.modules.task.dto.TaskStageContext;
import com.legalarg.annotator.modules.task.entity.Document;
import com.legalarg.annotator.modules.task.entity.DocumentStage;
import com.legalarg.annotator.modules.task.entity.Task;
import com.legalarg.annotator.modules.task.entity.TaskMember;
import com.legalarg.annotator.modules.task.repository.DocumentRepository;
import com.legalarg.annotator.modules.task.repository.DocumentStageRepository;
import com.legalarg.annotator.modules.task.repository.TaskMemberRepository;
import com.legalarg.annotator.modules.task.repository.TaskRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 供 annotation 模块调用的 task 应用服务门面（模块间不直接访问 Repository）。
 */
@Service
public class TaskStageGateway {

    private static final String ROLE_ANNOTATOR = "annotator";

    private final TaskRepository taskRepository;
    private final TaskMemberRepository taskMemberRepository;
    private final DocumentRepository documentRepository;
    private final DocumentStageRepository documentStageRepository;

    public TaskStageGateway(
            TaskRepository taskRepository,
            TaskMemberRepository taskMemberRepository,
            DocumentRepository documentRepository,
            DocumentStageRepository documentStageRepository) {
        this.taskRepository = taskRepository;
        this.taskMemberRepository = taskMemberRepository;
        this.documentRepository = documentRepository;
        this.documentStageRepository = documentStageRepository;
    }

    /**
     * 仅校验当前用户是否为该任务的标注员；用于幂等重放前的权限检查。
     */
    public void requireAnnotatorRole(String taskId, String userId) {
        Long count = taskMemberRepository.selectCount(Wrappers.<TaskMember>lambdaQuery()
                .eq(TaskMember::getTaskId, taskId)
                .eq(TaskMember::getUserId, userId)
                .eq(TaskMember::getRole, ROLE_ANNOTATOR));
        if (count != null && count > 0) {
            return;
        }
        if (taskRepository.selectById(taskId) == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "任务不存在");
        }
        throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "仅本任务标注员可访问标注内容");
    }

    /**
     * 校验任务/文书归属与当前阶段；lock=true 时以行锁锁定目标阶段行（需在调用方事务内）。
     */
    public TaskStageAccess getAnnotatorStage(
            String taskId, String docId, String stage, String userId, boolean lock) {
        requireAnnotatorRole(taskId, userId);
        com.legalarg.annotator.modules.task.entity.Task task = taskRepository.selectById(taskId);
        Document document = documentRepository.selectById(docId);
        if (document == null || !taskId.equals(document.getTaskId())) {
            throw new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "文书不存在");
        }

        LambdaQueryWrapper<DocumentStage> stageQuery = Wrappers.<DocumentStage>lambdaQuery()
                .eq(DocumentStage::getTaskId, taskId)
                .eq(DocumentStage::getDocId, docId)
                .eq(DocumentStage::getStage, stage);
        if (lock) {
            stageQuery.last("FOR UPDATE");
        }
        DocumentStage requested = documentStageRepository.selectOne(stageQuery);
        if (requested == null) {
            throw new ApiException(HttpStatus.CONFLICT, "STAGE_MISMATCH", "阶段不匹配或不是当前阶段");
        }
        List<DocumentStage> allStages = documentStageRepository.selectList(
                Wrappers.<DocumentStage>lambdaQuery()
                        .eq(DocumentStage::getTaskId, taskId)
                        .eq(DocumentStage::getDocId, docId));
        DocumentStage current = allStages.stream()
                .max(java.util.Comparator.comparingInt(item -> stageRank(item.getStage())))
                .orElse(requested);
        if (!stage.equals(current.getStage())) {
            throw new ApiException(HttpStatus.CONFLICT, "STAGE_MISMATCH", "阶段不匹配或不是当前阶段");
        }

        List<String> annotatorIds = taskMemberRepository.selectList(
                        Wrappers.<TaskMember>lambdaQuery()
                                .eq(TaskMember::getTaskId, taskId)
                                .eq(TaskMember::getRole, ROLE_ANNOTATOR))
                .stream()
                .map(TaskMember::getUserId)
                .distinct()
                .toList();
        return new TaskStageAccess(
                taskId,
                docId,
                document.getName(),
                document.getFullText(),
                document.getReasoningStart(),
                document.getReasoningEnd(),
                requested.getId(),
                requested.getStage(),
                requested.getStageStatus(),
                Boolean.TRUE.equals(requested.getStageLocked()),
                requested.getAdjudicationRound() == null ? 0 : requested.getAdjudicationRound(),
                annotatorIds,
                task == null ? null : task.getGuideId());
    }

    /**
     * 012 导出创建使用的任务行锁，用于串行化同一任务的 requestId 幂等与上传消费。
     * 调用方必须在事务内调用。
     */
    public void lockTask(String taskId) {
        Task task = taskRepository.selectOne(
                Wrappers.<Task>lambdaQuery().eq(Task::getId, taskId).last("FOR UPDATE"));
        if (task == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "任务不存在");
        }
    }

    /**
     * 012 结果/导出使用的文书清单；调用方负责参与者与完成状态校验。
     */
    public List<TaskDocumentView> getTaskDocuments(String taskId) {
        Task task = taskRepository.selectById(taskId);
        if (task == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "任务不存在");
        }
        return documentRepository.selectList(
                        Wrappers.<Document>lambdaQuery()
                                .eq(Document::getTaskId, taskId)
                                .orderByAsc(Document::getSortOrder))
                .stream()
                .map(document -> new TaskDocumentView(
                        document.getId(), document.getName(), document.getFullText(),
                        document.getReasoningStart(), document.getReasoningEnd(),
                        document.getSortOrder() == null ? 0 : document.getSortOrder()))
                .toList();
    }

    /**
     * 裁定/批注/导出使用的任务参与者查询；不改变参与者权限状态。
     */
    public TaskParticipation getTaskParticipation(String taskId) {
        Task task = taskRepository.selectById(taskId);
        if (task == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "任务不存在");
        }
        List<TaskMember> members = taskMemberRepository.selectList(
                Wrappers.<TaskMember>lambdaQuery().eq(TaskMember::getTaskId, taskId));
        return new TaskParticipation(
                task.getId(),
                task.getName(),
                task.getCreatorId(),
                task.getGuideId(),
                task.getStatus(),
                task.getCompletedAt(),
                ids(members, "annotator"),
                ids(members, "adjudicator"),
                ids(members, "expert"));
    }

    /**
     * 读取任务/文书/阶段上下文；lock=true 时锁定该阶段行。调用方负责角色与当前裁定权校验。
     */
    public TaskStageContext getStageContext(String taskId, String docId, String stage, boolean lock) {
        return getStageContext(taskId, docId, stage, lock, true);
    }

    public TaskStageContext getStageContext(
            String taskId, String docId, String stage, boolean lock, boolean requireCurrent) {
        TaskParticipation participation = getTaskParticipation(taskId);
        Document document = documentRepository.selectById(docId);
        if (document == null || !taskId.equals(document.getTaskId())) {
            throw new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "文书不存在");
        }
        LambdaQueryWrapper<DocumentStage> query = Wrappers.<DocumentStage>lambdaQuery()
                .eq(DocumentStage::getTaskId, taskId)
                .eq(DocumentStage::getDocId, docId)
                .eq(DocumentStage::getStage, stage);
        if (lock) {
            query.last("FOR UPDATE");
        }
        DocumentStage requested = documentStageRepository.selectOne(query);
        if (requested == null) {
            throw new ApiException(HttpStatus.CONFLICT, "STAGE_MISMATCH", "阶段不匹配或不是当前阶段");
        }
        List<DocumentStage> all = documentStageRepository.selectList(
                Wrappers.<DocumentStage>lambdaQuery()
                        .eq(DocumentStage::getTaskId, taskId)
                        .eq(DocumentStage::getDocId, docId));
        DocumentStage current = all.stream()
                .max(java.util.Comparator.comparingInt(item -> stageRank(item.getStage())))
                .orElse(requested);
        if (requireCurrent && !stage.equals(current.getStage())) {
            throw new ApiException(HttpStatus.CONFLICT, "STAGE_MISMATCH", "阶段不匹配或不是当前阶段");
        }
        return new TaskStageContext(
                participation,
                docId,
                document.getName(),
                document.getFullText(),
                document.getReasoningStart(),
                document.getReasoningEnd(),
                requested.getId(),
                requested.getStage(),
                requested.getStageStatus(),
                Boolean.TRUE.equals(requested.getStageLocked()),
                requested.getAdjudicationRound() == null ? 0 : requested.getAdjudicationRound(),
                requested.getAdjudicationStartedAt());
    }

    /**
     * pending_adjudication → adjudicating，锁定标注提交。必须在阶段行锁与事务内调用。
     */
    public boolean beginAdjudication(String stageRowId, LocalDateTime now) {
        int updated = documentStageRepository.update(
                null,
                Wrappers.<DocumentStage>lambdaUpdate()
                        .eq(DocumentStage::getId, stageRowId)
                        .eq(DocumentStage::getStageStatus, "pending_adjudication")
                        .eq(DocumentStage::getStageLocked, false)
                        .set(DocumentStage::getStageStatus, "adjudicating")
                        .set(DocumentStage::getStageLocked, true)
                        .set(DocumentStage::getAdjudicationStartedAt, now)
                        .set(DocumentStage::getUpdatedAt, now));
        return updated > 0;
    }

    /**
     * adjudicating → annotating（打回/取消），并递增重开轮次，要求全部标注员重新提交。
     */
    public boolean reopenAdjudication(String stageRowId, int currentRound, LocalDateTime now) {
        int updated = documentStageRepository.update(
                null,
                Wrappers.<DocumentStage>lambdaUpdate()
                        .eq(DocumentStage::getId, stageRowId)
                        .eq(DocumentStage::getStageStatus, "adjudicating")
                        .set(DocumentStage::getStageStatus, "annotating")
                        .set(DocumentStage::getStageLocked, false)
                        .set(DocumentStage::getAdjudicationStartedAt, null)
                        .set(DocumentStage::getAdjudicationRound, currentRound + 1)
                        .set(DocumentStage::getUpdatedAt, now));
        return updated > 0;
    }

    /**
     * 确认采纳：当前阶段 completed，建立下一阶段 annotating；关系阶段完成时在所有文书都完成时
     * 将任务标记为 completed。必须在阶段行锁与事务内调用。
     */
    public boolean completeAdjudication(TaskStageContext context, LocalDateTime now) {
        int updated = documentStageRepository.update(
                null,
                Wrappers.<DocumentStage>lambdaUpdate()
                        .eq(DocumentStage::getId, context.stageRowId())
                        .eq(DocumentStage::getStageStatus, "adjudicating")
                        .set(DocumentStage::getStageStatus, "completed")
                        .set(DocumentStage::getStageLocked, false)
                        .set(DocumentStage::getUpdatedAt, now));
        if (updated == 0) {
            return false;
        }
        String nextStage = switch (context.stage()) {
            case "cutting" -> "element";
            case "element" -> "relation";
            default -> null;
        };
        if (nextStage != null) {
            DocumentStage next = new DocumentStage();
            next.setId(UlidCreator.getUlid().toString().toUpperCase());
            next.setTaskId(context.task().taskId());
            next.setDocId(context.docId());
            next.setStage(nextStage);
            next.setStageStatus("annotating");
            next.setStageLocked(false);
            next.setAdjudicationStartedAt(null);
            next.setAdjudicationRound(0);
            next.setCreatedAt(now);
            next.setUpdatedAt(now);
            documentStageRepository.insert(next);
        } else if ("relation".equals(context.stage())) {
            completeTaskIfAllDocumentsDone(context.task().taskId(), now);
        }
        return true;
    }

    private void completeTaskIfAllDocumentsDone(String taskId, LocalDateTime now) {
        Long totalDocuments = documentRepository.selectCount(
                Wrappers.<Document>lambdaQuery().eq(Document::getTaskId, taskId));
        if (totalDocuments == null || totalDocuments == 0) {
            return;
        }
        List<DocumentStage> relationStages = documentStageRepository.selectList(
                Wrappers.<DocumentStage>lambdaQuery()
                        .eq(DocumentStage::getTaskId, taskId)
                        .eq(DocumentStage::getStage, "relation"));
        Set<String> finishedDocs = relationStages.stream()
                .filter(stage -> "completed".equals(stage.getStageStatus()))
                .map(DocumentStage::getDocId)
                .collect(Collectors.toSet());
        if (finishedDocs.size() >= totalDocuments) {
            taskRepository.update(
                    null,
                    Wrappers.<Task>lambdaUpdate()
                            .eq(Task::getId, taskId)
                            .eq(Task::getStatus, "in_progress")
                            .set(Task::getStatus, "completed")
                            .set(Task::getCompletedAt, now)
                            .set(Task::getUpdatedAt, now));
        }
    }

    private static List<String> ids(List<TaskMember> members, String role) {
        return members.stream()
                .filter(member -> role.equals(member.getRole()))
                .map(TaskMember::getUserId)
                .distinct()
                .toList();
    }

    /**
     * 条件推进阶段状态；只有当前状态与 expectedStatus 一致才更新，避免并发重复推进。
     */
    public boolean transitStageStatus(String stageRowId, String expectedStatus, String newStatus) {
        int updated = documentStageRepository.update(
                null,
                Wrappers.<DocumentStage>lambdaUpdate()
                        .eq(DocumentStage::getId, stageRowId)
                        .eq(DocumentStage::getStageStatus, expectedStatus)
                        .set(DocumentStage::getStageStatus, newStatus)
                        .set(DocumentStage::getStageLocked, false)
                        .set(DocumentStage::getUpdatedAt, LocalDateTime.now()));
        return updated > 0;
    }

    private static int stageRank(String stage) {
        return switch (stage == null ? "" : stage) {
            case "cutting" -> 0;
            case "element" -> 1;
            case "relation" -> 2;
            default -> -1;
        };
    }
}

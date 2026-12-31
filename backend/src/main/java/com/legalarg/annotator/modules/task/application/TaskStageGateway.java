package com.legalarg.annotator.modules.task.application;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.modules.task.dto.TaskStageAccess;
import com.legalarg.annotator.modules.task.entity.Document;
import com.legalarg.annotator.modules.task.entity.DocumentStage;
import com.legalarg.annotator.modules.task.entity.TaskMember;
import com.legalarg.annotator.modules.task.repository.DocumentRepository;
import com.legalarg.annotator.modules.task.repository.DocumentStageRepository;
import com.legalarg.annotator.modules.task.repository.TaskMemberRepository;
import com.legalarg.annotator.modules.task.repository.TaskRepository;
import java.time.LocalDateTime;
import java.util.List;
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
                annotatorIds);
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

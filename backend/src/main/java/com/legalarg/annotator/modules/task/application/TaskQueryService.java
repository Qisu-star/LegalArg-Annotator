package com.legalarg.annotator.modules.task.application;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.legalarg.annotator.common.adjudication.AdjudicationTaskState;
import com.legalarg.annotator.common.adjudication.AdjudicationTaskStateQuery;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.export.ExportSummaryItem;
import com.legalarg.annotator.common.export.ExportSummaryQuery;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.task.dto.ExportBrief;
import com.legalarg.annotator.modules.task.dto.ManagedTaskItem;
import com.legalarg.annotator.modules.task.dto.ManagedTaskPage;
import com.legalarg.annotator.modules.task.dto.MyTaskAction;
import com.legalarg.annotator.modules.task.dto.MyTaskItem;
import com.legalarg.annotator.modules.task.dto.MyTaskPage;
import com.legalarg.annotator.modules.task.entity.DocumentStage;
import com.legalarg.annotator.modules.task.entity.Task;
import com.legalarg.annotator.modules.task.entity.TaskMember;
import com.legalarg.annotator.modules.task.repository.DocumentStageRepository;
import com.legalarg.annotator.modules.task.repository.TaskMemberRepository;
import com.legalarg.annotator.modules.task.repository.TaskRepository;
import com.legalarg.annotator.modules.user.application.UserQueryService;
import com.legalarg.annotator.modules.user.dto.AssignableUser;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 005 我的任务与管理员任务管理查询服务。
 *
 * <p>普通用户列表按成员关系裁剪，管理员列表只返回任务元数据；本服务不提供任务删除、
 * 人员/文书/指南修改或任何内容读取操作。</p>
 */
@Service
public class TaskQueryService {

    private static final String ACCOUNT_NORMAL = "normal";
    private static final String STATUS_IN_PROGRESS = "in_progress";
    private static final String STATUS_COMPLETED = "completed";
    private static final String STAGE_CUTTING = "cutting";
    private static final String STAGE_ELEMENT = "element";
    private static final String STAGE_RELATION = "relation";
    private static final String STAGE_ANNOTATING = "annotating";
    private static final String STAGE_PENDING_ADJUDICATION = "pending_adjudication";
    private static final String STAGE_ADJUDICATING = "adjudicating";
    private static final String STAGE_COMPLETED = "completed";

    private static final List<String> ROLE_ORDER =
            List.of("creator", "annotator", "adjudicator", "expert");
    private static final Map<String, String> ROLE_LABELS = Map.of(
            "creator", "创建者",
            "annotator", "标注员",
            "adjudicator", "裁定者",
            "expert", "专家");

    private final TaskRepository taskRepository;
    private final TaskMemberRepository taskMemberRepository;
    private final DocumentStageRepository documentStageRepository;
    private final UserQueryService userQueryService;
    private final ExportSummaryQuery exportSummaryQuery;
    private final AdjudicationTaskStateQuery adjudicationTaskStateQuery;

    public TaskQueryService(
            TaskRepository taskRepository,
            TaskMemberRepository taskMemberRepository,
            DocumentStageRepository documentStageRepository,
            UserQueryService userQueryService,
            ExportSummaryQuery exportSummaryQuery,
            AdjudicationTaskStateQuery adjudicationTaskStateQuery) {
        this.taskRepository = taskRepository;
        this.taskMemberRepository = taskMemberRepository;
        this.documentStageRepository = documentStageRepository;
        this.userQueryService = userQueryService;
        this.exportSummaryQuery = exportSummaryQuery;
        this.adjudicationTaskStateQuery = adjudicationTaskStateQuery;
    }

    public MyTaskPage listMyTasks(String q, int page, int pageSize, CurrentUser currentUser) {
        requireOrdinary(currentUser);
        validatePaging(q, page, pageSize);

        List<TaskMember> memberships = taskMemberRepository.selectList(
                Wrappers.<TaskMember>lambdaQuery().eq(TaskMember::getUserId, currentUser.id()));
        Set<String> taskIds = memberships.stream()
                .map(TaskMember::getTaskId)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        if (taskIds.isEmpty()) {
            return new MyTaskPage(List.of(), 0, page, pageSize);
        }

        long total = countTasks(q, taskIds);
        List<Task> tasks = taskRepository.selectList(
                taskQuery(q, taskIds)
                        .orderByDesc(Task::getCreatedAt)
                        .orderByDesc(Task::getId)
                        .last(limitClause(page, pageSize)));
        if (tasks.isEmpty()) {
            return new MyTaskPage(List.of(), total, page, pageSize);
        }

        Set<String> pageTaskIds = tasks.stream().map(Task::getId).collect(Collectors.toCollection(LinkedHashSet::new));
        Map<String, List<TaskMember>> membersByTask = membersByTask(pageTaskIds);
        Map<String, List<DocumentStage>> stagesByTask = stagesByTask(pageTaskIds);
        Map<String, AssignableUser> users = resolveUsers(tasks, membersByTask);

        List<MyTaskItem> items = tasks.stream()
                .map(task -> toMyTaskItem(
                        task,
                        membersByTask.getOrDefault(task.getId(), List.of()),
                        stagesByTask.getOrDefault(task.getId(), List.of()),
                        users,
                        currentUser.id()))
                .toList();
        return new MyTaskPage(items, total, page, pageSize);
    }

    public ManagedTaskPage listManagedTasks(String q, int page, int pageSize, CurrentUser currentUser) {
        requireAdmin(currentUser);
        validatePaging(q, page, pageSize);

        long total = countTasks(q, null);
        List<Task> tasks = taskRepository.selectList(
                taskQuery(q, null)
                        .orderByDesc(Task::getCreatedAt)
                        .orderByDesc(Task::getId)
                        .last(limitClause(page, pageSize)));
        if (tasks.isEmpty()) {
            return new ManagedTaskPage(List.of(), total, page, pageSize);
        }

        Set<String> pageTaskIds = tasks.stream().map(Task::getId).collect(Collectors.toCollection(LinkedHashSet::new));
        Map<String, List<TaskMember>> membersByTask = membersByTask(pageTaskIds);
        Map<String, AssignableUser> users = resolveUsers(tasks, membersByTask);
        Map<String, List<ExportSummaryItem>> exportsByTask =
                exportSummaryQuery.findByTaskIds(pageTaskIds);

        List<ManagedTaskItem> items = tasks.stream()
                .map(task -> toManagedTaskItem(
                        task, membersByTask.getOrDefault(task.getId(), List.of()), users,
                        exportsByTask.getOrDefault(task.getId(), List.of())))
                .toList();
        return new ManagedTaskPage(items, total, page, pageSize);
    }

    private MyTaskItem toMyTaskItem(
            Task task,
            List<TaskMember> members,
            List<DocumentStage> stages,
            Map<String, AssignableUser> users,
            String currentUserId) {
        List<TaskMember> currentUserMembers = members.stream()
                .filter(member -> currentUserId.equals(member.getUserId()))
                .toList();
        List<String> roleCodes = currentUserMembers.stream().map(TaskMember::getRole).distinct().toList();
        List<String> roleLabels = ROLE_ORDER.stream()
                .filter(roleCodes::contains)
                .map(ROLE_LABELS::get)
                .toList();

        Set<String> participantIds = members.stream()
                .filter(member -> !task.getCreatorId().equals(member.getUserId()))
                .map(TaskMember::getUserId)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        String participants = participantIds.stream()
                .map(id -> displayName(id, users))
                .collect(Collectors.joining("、"));

        String updatedAt = task.getUpdatedAt() != null
                ? task.getUpdatedAt().toString()
                : task.getCreatedAt().toString();
        String summary = stageSummary(task.getStatus(), stages);
        if (!STATUS_COMPLETED.equals(task.getStatus()) && roleCodes.contains("annotator")) {
            Optional<DocumentStage> rejected = rejectedAnnotatingStage(
                    task.getId(), currentStages(stages));
            if (rejected.isPresent()) {
                summary = stageLabel(rejected.get().getStage()) + " · 已打回（待重新标注）";
            }
        }
        return new MyTaskItem(
                task.getId(),
                task.getName(),
                displayName(task.getCreatorId(), users),
                participants,
                roleLabels,
                task.getStatus(),
                summary,
                updatedAt,
                buildActions(task.getId(), task.getStatus(), currentUserId, roleCodes, stages));
    }

    private ManagedTaskItem toManagedTaskItem(
            Task task,
            List<TaskMember> members,
            Map<String, AssignableUser> users,
            List<ExportSummaryItem> exports) {
        List<String> annotators = members.stream()
                .filter(member -> "annotator".equals(member.getRole()))
                .sorted(Comparator.comparing(TaskMember::getId))
                .map(member -> displayName(member.getUserId(), users))
                .toList();
        String adjudicator = members.stream()
                .filter(member -> "adjudicator".equals(member.getRole()))
                .min(Comparator.comparing(TaskMember::getId))
                .map(member -> displayName(member.getUserId(), users))
                .orElse("");
        String expert = members.stream()
                .filter(member -> "expert".equals(member.getRole()))
                .min(Comparator.comparing(TaskMember::getId))
                .map(member -> displayName(member.getUserId(), users))
                .orElse(null);
        return new ManagedTaskItem(
                task.getId(),
                task.getName(),
                displayName(task.getCreatorId(), users),
                annotators,
                adjudicator,
                expert,
                task.getStatus(),
                task.getCreatedAt().toString(),
                exports.stream().map(item -> new ExportBrief(
                        item.format(), item.status(), item.createdAt())).toList());
    }

    private Map<String, List<TaskMember>> membersByTask(Set<String> taskIds) {
        List<TaskMember> members = taskMemberRepository.selectList(
                Wrappers.<TaskMember>lambdaQuery().in(TaskMember::getTaskId, taskIds));
        return members.stream().collect(Collectors.groupingBy(
                TaskMember::getTaskId, LinkedHashMap::new, Collectors.toList()));
    }

    private Map<String, List<DocumentStage>> stagesByTask(Set<String> taskIds) {
        List<DocumentStage> stages = documentStageRepository.selectList(
                Wrappers.<DocumentStage>lambdaQuery().in(DocumentStage::getTaskId, taskIds));
        return stages.stream().collect(Collectors.groupingBy(
                DocumentStage::getTaskId, LinkedHashMap::new, Collectors.toList()));
    }

    private Map<String, AssignableUser> resolveUsers(
            List<Task> tasks, Map<String, List<TaskMember>> membersByTask) {
        Set<String> userIds = new LinkedHashSet<>();
        for (Task task : tasks) {
            userIds.add(task.getCreatorId());
            userIds.addAll(membersByTask.getOrDefault(task.getId(), List.of()).stream()
                    .map(TaskMember::getUserId)
                    .toList());
        }
        return userQueryService.findNormalUsersByIds(userIds);
    }

    private String displayName(String userId, Map<String, AssignableUser> users) {
        AssignableUser user = users.get(userId);
        if (user == null) {
            return userId;
        }
        if (user.displayName() != null && !user.displayName().isBlank()) {
            return user.displayName();
        }
        return user.username();
    }

    /**
     * 先按每份文书取最靠后的阶段（已完成的旧阶段不当作当前阶段），再取最靠前的未完成阶段展示。
     */
    private String stageSummary(String taskStatus, List<DocumentStage> stages) {
        if (STATUS_COMPLETED.equals(taskStatus)) {
            return "全部文书已完成 · 结果已冻结";
        }
        List<DocumentStage> currentStages = currentStages(stages);
        if (currentStages.isEmpty()) {
            return "阶段尚未初始化";
        }
        if (currentStages.stream().allMatch(stage -> STAGE_COMPLETED.equals(stage.getStageStatus()))) {
            return "全部文书的阶段已完成";
        }
        DocumentStage stage = currentStages.stream()
                .filter(candidate -> !STAGE_COMPLETED.equals(candidate.getStageStatus()))
                .min(Comparator.comparingInt((DocumentStage item) -> stageRank(item.getStage()))
                        .thenComparingInt(item -> stageStatusRank(item.getStageStatus())))
                .orElseThrow();
        return stageLabel(stage.getStage()) + " · " + stageStatusLabel(stage.getStageStatus());
    }

    private List<MyTaskAction> buildActions(
            String taskId,
            String taskStatus,
            String currentUserId,
            List<String> roleCodes,
            List<DocumentStage> stages) {
        List<MyTaskAction> actions = new ArrayList<>();
        if (STATUS_COMPLETED.equals(taskStatus)) {
            actions.add(new MyTaskAction("result", "查看结果", true, null));
            actions.add(new MyTaskAction("export", "导出数据", true, null));
            return actions;
        }

        List<DocumentStage> currentStages = currentStages(stages);
        boolean isAnnotator = roleCodes.contains("annotator");
        boolean isAdjudicator = roleCodes.contains("adjudicator");
        boolean isExpert = roleCodes.contains("expert");

        if (isAnnotator) {
            DocumentStage target = firstStage(currentStages, Set.of(STAGE_ANNOTATING, STAGE_PENDING_ADJUDICATION));
            if (target != null) {
                actions.add(new MyTaskAction(
                        "annotate", "进入" + stageLabel(target.getStage()), true, null,
                        target.getStage(), target.getDocId()));
            } else {
                String reason = currentStages.isEmpty()
                        ? "阶段尚未初始化"
                        : currentStages.stream().anyMatch(stage -> STAGE_ADJUDICATING.equals(stage.getStageStatus()))
                                ? "当前阶段正在裁定，标注已锁定"
                                : "当前没有可标注的阶段";
                actions.add(new MyTaskAction(
                        "annotate", "进入" + actionStageLabel(currentStages) + "标注", false, reason, null, null));
            }
            Optional<CommentsCandidate> rejected = firstRejected(taskId, currentStages);
            rejected.ifPresent(candidate -> actions.add(new MyTaskAction(
                    "comments",
                    "查看批注",
                    true,
                    null,
                    candidate.stage().getStage(),
                    candidate.stage().getDocId(),
                    candidate.state().id())));
        }

        if (isAdjudicator) {
            AdjudicationCandidate candidate = adjudicatorCandidate(
                    taskId, currentUserId, isExpert, currentStages);
            if (candidate != null) {
                actions.add(new MyTaskAction(
                        "adjudicate",
                        "进入" + stageShortLabel(candidate.stage().getStage()) + "裁定",
                        true,
                        null,
                        candidate.stage().getStage(),
                        candidate.stage().getDocId(),
                        candidate.state() == null ? null : candidate.state().id()));
            } else {
                actions.add(new MyTaskAction(
                        "adjudicate",
                        "进入" + actionStageLabel(currentStages) + "裁定",
                        false,
                        adjudicatorDisabledReason(taskId, currentUserId, currentStages),
                        null,
                        null));
            }
        } else if (isExpert) {
            AdjudicationCandidate candidate = expertCandidate(taskId, currentUserId, currentStages);
            if (candidate != null) {
                actions.add(new MyTaskAction(
                        "adjudicate",
                        "进入" + stageShortLabel(candidate.stage().getStage()) + "裁定",
                        true,
                        null,
                        candidate.stage().getStage(),
                        candidate.stage().getDocId(),
                        candidate.state().id()));
            } else {
                actions.add(new MyTaskAction(
                        "adjudicate",
                        "进入" + actionStageLabel(currentStages) + "裁定",
                        false,
                        "专家尚未收到裁定移交",
                        null,
                        null));
            }
        }

        actions.add(new MyTaskAction("result", "查看结果", false, "任务尚未完成"));
        return actions;
    }

    private Optional<DocumentStage> rejectedAnnotatingStage(
            String taskId, List<DocumentStage> currentStages) {
        for (DocumentStage stage : sortedCurrentStages(currentStages)) {
            if (!STAGE_ANNOTATING.equals(stage.getStageStatus())) {
                continue;
            }
            if (adjudicationTaskStateQuery.findLatestRejected(
                    taskId, stage.getDocId(), stage.getStage()).isPresent()) {
                return Optional.of(stage);
            }
        }
        return Optional.empty();
    }

    private Optional<CommentsCandidate> firstRejected(String taskId, List<DocumentStage> currentStages) {
        for (DocumentStage stage : sortedCurrentStages(currentStages)) {
            if (STAGE_COMPLETED.equals(stage.getStageStatus())) {
                continue;
            }
            Optional<AdjudicationTaskState> rejected = adjudicationTaskStateQuery.findLatestRejected(
                    taskId, stage.getDocId(), stage.getStage());
            if (rejected.isPresent()) {
                return Optional.of(new CommentsCandidate(stage, rejected.get()));
            }
        }
        return Optional.empty();
    }

    private AdjudicationCandidate adjudicatorCandidate(
            String taskId,
            String currentUserId,
            boolean isExpert,
            List<DocumentStage> currentStages) {
        for (DocumentStage stage : pendingOrAdjudicating(currentStages)) {
            if (STAGE_PENDING_ADJUDICATION.equals(stage.getStageStatus())) {
                return new AdjudicationCandidate(stage, null);
            }
            Optional<AdjudicationTaskState> active = adjudicationTaskStateQuery.findActiveDraft(
                    taskId, stage.getDocId(), stage.getStage());
            if (active.isEmpty()) {
                return new AdjudicationCandidate(stage, null);
            }
            AdjudicationTaskState state = active.get();
            if (state.transferredExpertId() == null
                    && currentUserId.equals(state.adjudicatorId())) {
                return new AdjudicationCandidate(stage, state);
            }
            if (isExpert && currentUserId.equals(state.transferredExpertId())) {
                return new AdjudicationCandidate(stage, state);
            }
        }
        return null;
    }

    private AdjudicationCandidate expertCandidate(
            String taskId, String currentUserId, List<DocumentStage> currentStages) {
        for (DocumentStage stage : sortedCurrentStages(currentStages)) {
            if (!STAGE_ADJUDICATING.equals(stage.getStageStatus())) {
                continue;
            }
            Optional<AdjudicationTaskState> active = adjudicationTaskStateQuery.findActiveDraft(
                    taskId, stage.getDocId(), stage.getStage());
            if (active.isPresent()
                    && currentUserId.equals(active.get().transferredExpertId())) {
                return new AdjudicationCandidate(stage, active.get());
            }
        }
        return null;
    }

    private String adjudicatorDisabledReason(
            String taskId, String currentUserId, List<DocumentStage> currentStages) {
        for (DocumentStage stage : pendingOrAdjudicating(currentStages)) {
            if (!STAGE_ADJUDICATING.equals(stage.getStageStatus())) {
                continue;
            }
            Optional<AdjudicationTaskState> active = adjudicationTaskStateQuery.findActiveDraft(
                    taskId, stage.getDocId(), stage.getStage());
            if (active.isPresent()) {
                AdjudicationTaskState state = active.get();
                if (state.transferredExpertId() != null) {
                    return "当前阶段已移交专家";
                }
                if (!currentUserId.equals(state.adjudicatorId())) {
                    return "当前阶段由其他裁定者处理";
                }
            }
        }
        return "当前阶段尚未进入待裁定";
    }

    private List<DocumentStage> pendingOrAdjudicating(List<DocumentStage> currentStages) {
        return sortedCurrentStages(currentStages).stream()
                .filter(stage -> STAGE_PENDING_ADJUDICATION.equals(stage.getStageStatus())
                        || STAGE_ADJUDICATING.equals(stage.getStageStatus()))
                .toList();
    }

    private List<DocumentStage> sortedCurrentStages(List<DocumentStage> currentStages) {
        return currentStages.stream()
                .sorted(Comparator.comparingInt((DocumentStage item) -> stageRank(item.getStage()))
                        .thenComparingInt(item -> stageStatusRank(item.getStageStatus())))
                .toList();
    }

    /**
     * 入口标签使用阶段简称，如“进入切割标注”“进入要素裁定”。
     */
    private String actionStageLabel(List<DocumentStage> currentStages) {
        if (currentStages.isEmpty()) {
            return "";
        }
        DocumentStage stage = currentStages.stream()
                .filter(candidate -> !STAGE_COMPLETED.equals(candidate.getStageStatus()))
                .min(Comparator.comparingInt((DocumentStage item) -> stageRank(item.getStage())))
                .orElse(currentStages.get(0));
        return stageShortLabel(stage.getStage());
    }

    private static String stageShortLabel(String stage) {
        return switch (stage == null ? "" : stage) {
            case STAGE_CUTTING -> "切割";
            case STAGE_ELEMENT -> "要素";
            case STAGE_RELATION -> "关系";
            default -> "";
        };
    }

    /**
     * 返回当前阶段列表：每份文书取最靠后的阶段；同一文书多行时以 stage_rank 较大者为准。
     */
    private List<DocumentStage> currentStages(List<DocumentStage> stages) {
        Map<String, DocumentStage> latestByDocument = new LinkedHashMap<>();
        for (DocumentStage stage : stages) {
            DocumentStage existing = latestByDocument.get(stage.getDocId());
            if (existing == null || stageRank(stage.getStage()) > stageRank(existing.getStage())) {
                latestByDocument.put(stage.getDocId(), stage);
            }
        }
        return new ArrayList<>(latestByDocument.values());
    }

    private DocumentStage firstStage(List<DocumentStage> stages, Set<String> statuses) {
        return stages.stream()
                .filter(stage -> statuses.contains(stage.getStageStatus()))
                .min(Comparator.comparingInt((DocumentStage item) -> stageRank(item.getStage()))
                        .thenComparingInt(item -> stageStatusRank(item.getStageStatus())))
                .orElse(null);
    }

    private static int stageRank(String stage) {
        return switch (stage == null ? "" : stage) {
            case STAGE_CUTTING -> 0;
            case STAGE_ELEMENT -> 1;
            case STAGE_RELATION -> 2;
            default -> 99;
        };
    }

    private static int stageStatusRank(String status) {
        return switch (status == null ? "" : status) {
            case STAGE_ANNOTATING -> 0;
            case STAGE_PENDING_ADJUDICATION -> 1;
            case STAGE_ADJUDICATING -> 2;
            case STAGE_COMPLETED -> 3;
            default -> 99;
        };
    }

    private static String stageLabel(String stage) {
        return switch (stage == null ? "" : stage) {
            case STAGE_CUTTING -> "切割标注";
            case STAGE_ELEMENT -> "要素标注";
            case STAGE_RELATION -> "关系标注";
            default -> "未知阶段";
        };
    }

    private static String stageStatusLabel(String status) {
        return switch (status == null ? "" : status) {
            case STAGE_ANNOTATING -> "标注中";
            case STAGE_PENDING_ADJUDICATION -> "待裁定";
            case STAGE_ADJUDICATING -> "裁定中";
            case STAGE_COMPLETED -> "已完成";
            default -> "状态未知";
        };
    }

    private long countTasks(String q, Set<String> taskIds) {
        Long count = taskRepository.selectCount(taskQuery(q, taskIds));
        return count == null ? 0 : count;
    }

    private LambdaQueryWrapper<Task> taskQuery(String q, Set<String> taskIds) {
        LambdaQueryWrapper<Task> query = Wrappers.<Task>lambdaQuery();
        if (taskIds != null) {
            query.in(Task::getId, taskIds);
        }
        if (q != null && !q.isBlank()) {
            query.like(Task::getName, q.trim());
        }
        return query;
    }

    private static String limitClause(int page, int pageSize) {
        long offset = (long) (page - 1) * pageSize;
        return "LIMIT " + offset + ", " + pageSize;
    }

    private void requireOrdinary(CurrentUser currentUser) {
        if (currentUser == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "请先登录");
        }
        if (currentUser.isAdmin() || !ACCOUNT_NORMAL.equals(currentUser.accountType())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "仅普通用户可以查看我的任务");
        }
    }

    private void requireAdmin(CurrentUser currentUser) {
        if (currentUser == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "请先登录");
        }
        if (!currentUser.isAdmin()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "仅系统管理员可以查看任务管理列表");
        }
    }

    private void validatePaging(String q, int page, int pageSize) {
        if (page < 1) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "page 必须大于等于 1");
        }
        if (pageSize < 1 || pageSize > 100) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "pageSize 必须在 1 到 100 之间");
        }
        if (q != null && q.length() > 128) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "q 长度不能超过 128");
        }
    }

    private record AdjudicationCandidate(
            DocumentStage stage,
            AdjudicationTaskState state) {
    }

    private record CommentsCandidate(
            DocumentStage stage,
            AdjudicationTaskState state) {
    }
}

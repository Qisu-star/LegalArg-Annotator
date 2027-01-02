package com.legalarg.annotator.modules.task.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.legalarg.annotator.common.adjudication.AdjudicationTaskState;
import com.legalarg.annotator.common.adjudication.AdjudicationTaskStateQuery;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.export.ExportSummaryQuery;
import com.legalarg.annotator.common.security.CurrentUser;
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
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class TaskQueryServiceTest {

    private static final CurrentUser USER =
            new CurrentUser("U1", "user01", "normal", List.of());
    private static final CurrentUser ADMIN =
            new CurrentUser("ADMIN1", "admin", "admin", List.of());
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 31, 12, 0);

    private final TaskRepository taskRepository = mock(TaskRepository.class);
    private final TaskMemberRepository taskMemberRepository = mock(TaskMemberRepository.class);
    private final DocumentStageRepository documentStageRepository = mock(DocumentStageRepository.class);
    private final UserQueryService userQueryService = mock(UserQueryService.class);
    private final ExportSummaryQuery exportSummaryQuery = mock(ExportSummaryQuery.class);
    private final AdjudicationTaskStateQuery adjudicationTaskStateQuery =
            mock(AdjudicationTaskStateQuery.class);
    private final TaskQueryService service = new TaskQueryService(
            taskRepository, taskMemberRepository, documentStageRepository, userQueryService,
            exportSummaryQuery, adjudicationTaskStateQuery);

    @Test
    @DisplayName("AC-01 我的任务只返回本人参与的 task，并返回角色、参与人和阶段摘要")
    void listsMyParticipatedTasks() {
        Task task = task("T1", "网络服务合同争议", "U1", "in_progress");
        List<TaskMember> membership = List.of(member("T1", "U1", "annotator"));
        List<TaskMember> allMembers = List.of(
                member("T1", "U1", "creator"),
                member("T1", "U1", "annotator"),
                member("T1", "U2", "annotator"),
                member("T1", "U3", "adjudicator"));
        when(taskMemberRepository.selectList(any())).thenReturn(membership, allMembers);
        when(taskRepository.selectCount(any())).thenReturn(1L);
        when(taskRepository.selectList(any())).thenReturn(List.of(task));
        when(documentStageRepository.selectList(any()))
                .thenReturn(List.of(stage("T1", "D1", "cutting", "annotating")));
        when(userQueryService.findNormalUsersByIds(any())).thenReturn(users());

        MyTaskPage page = service.listMyTasks(null, 1, 20, USER);

        assertEquals(1, page.total());
        MyTaskItem item = page.items().get(0);
        assertEquals("T1", item.id());
        assertEquals("网络服务合同争议", item.name());
        assertEquals("创建者甲", item.creator());
        assertEquals("成员乙、成员丙", item.participants());
        assertEquals(List.of("创建者", "标注员"), item.roles());
        assertEquals("切割标注 · 标注中", item.stageSummary());
        assertEquals("2026-12-31T12:00", item.updatedAt());
        MyTaskAction annotate = action(item, "annotate");
        assertTrue(annotate.enabled());
        assertEquals("进入切割标注", annotate.label());
        assertEquals("cutting", annotate.stage());
        assertEquals("D1", annotate.docId());
        assertFalse(action(item, "result").enabled());
    }

    @Test
    @DisplayName("AC-01 未参与任何任务时返回空分页")
    void returnsEmptyPageWhenNoMemberships() {
        when(taskMemberRepository.selectList(any())).thenReturn(List.of());

        MyTaskPage page = service.listMyTasks("不存在", 2, 5, USER);

        assertEquals(0, page.total());
        assertTrue(page.items().isEmpty());
        assertEquals(2, page.page());
        assertEquals(5, page.pageSize());
        verifyNoInteractions(taskRepository, documentStageRepository, userQueryService);
    }

    @Test
    @DisplayName("AC-02 管理员不可查看我的任务，普通用户不可查看管理员列表，匿名均拒绝")
    void enforcesRoleSeparation() {
        ApiException adminMine = assertThrows(ApiException.class,
                () -> service.listMyTasks(null, 1, 20, ADMIN));
        assertEquals(HttpStatus.FORBIDDEN, adminMine.getStatus());

        ApiException ordinaryAdmin = assertThrows(ApiException.class,
                () -> service.listManagedTasks(null, 1, 20, USER));
        assertEquals(HttpStatus.FORBIDDEN, ordinaryAdmin.getStatus());

        ApiException anonymousMine = assertThrows(ApiException.class,
                () -> service.listMyTasks(null, 1, 20, null));
        assertEquals(HttpStatus.UNAUTHORIZED, anonymousMine.getStatus());

        ApiException anonymousAdmin = assertThrows(ApiException.class,
                () -> service.listManagedTasks(null, 1, 20, null));
        assertEquals(HttpStatus.UNAUTHORIZED, anonymousAdmin.getStatus());
    }

    @Test
    @DisplayName("AC-03 管理员列表只返回任务元数据与导出摘要字段")
    void listsManagedTaskMetadata() {
        Task task = task("T2", "物业收益归属", "U2", "in_progress");
        when(taskRepository.selectCount(any())).thenReturn(1L);
        when(taskRepository.selectList(any())).thenReturn(List.of(task));
        when(taskMemberRepository.selectList(any())).thenReturn(List.of(
                member("T2", "U1", "annotator"),
                member("T2", "U2", "annotator"),
                member("T2", "U3", "adjudicator")));
        when(documentStageRepository.selectList(any())).thenReturn(List.of());
        when(userQueryService.findNormalUsersByIds(any())).thenReturn(users());

        ManagedTaskPage page = service.listManagedTasks(null, 1, 20, ADMIN);

        ManagedTaskItem item = page.items().get(0);
        assertEquals("T2", item.id());
        assertEquals("成员乙", item.creator());
        assertEquals(List.of("创建者甲", "成员乙"), item.annotators());
        assertEquals("成员丙", item.adjudicator());
        assertNull(item.expert());
        assertTrue(item.exports().isEmpty());
        assertEquals("2026-12-31T12:00", item.createdAt());
    }

    @Test
    @DisplayName("AC-05 裁定者只在待裁定/裁定中阶段可进入裁定")
    void adjudicatorActionAvailability() {
        Task task = task("T3", "待裁定任务", "U2", "in_progress");
        List<TaskMember> membership = List.of(member("T3", "U1", "adjudicator"));
        List<TaskMember> allMembers = List.of(
                member("T3", "U2", "creator"),
                member("T3", "U3", "annotator"),
                member("T3", "U1", "adjudicator"));
        when(taskMemberRepository.selectList(any())).thenReturn(membership, allMembers);
        when(taskRepository.selectCount(any())).thenReturn(1L);
        when(taskRepository.selectList(any())).thenReturn(List.of(task));
        when(documentStageRepository.selectList(any()))
                .thenReturn(List.of(stage("T3", "D1", "cutting", "pending_adjudication")));
        when(userQueryService.findNormalUsersByIds(any())).thenReturn(users());

        MyTaskPage page = service.listMyTasks(null, 1, 20, USER);
        MyTaskAction action = action(page.items().get(0), "adjudicate");

        assertTrue(action.enabled());
        assertEquals("进入切割裁定", action.label());
        assertEquals("cutting", action.stage());
        assertEquals("D1", action.docId());
    }

    @Test
    @DisplayName("AC-05 标注员在裁定中阶段看到锁定原因")
    void annotatorLockedWhenAdjudicating() {
        Task task = task("T4", "裁定中任务", "U2", "in_progress");
        List<TaskMember> membership = List.of(member("T4", "U1", "annotator"));
        List<TaskMember> allMembers = List.of(
                member("T4", "U2", "creator"),
                member("T4", "U1", "annotator"),
                member("T4", "U3", "adjudicator"));
        when(taskMemberRepository.selectList(any())).thenReturn(membership, allMembers);
        when(taskRepository.selectCount(any())).thenReturn(1L);
        when(taskRepository.selectList(any())).thenReturn(List.of(task));
        when(documentStageRepository.selectList(any()))
                .thenReturn(List.of(stage("T4", "D1", "cutting", "adjudicating")));
        when(userQueryService.findNormalUsersByIds(any())).thenReturn(users());

        MyTaskPage page = service.listMyTasks(null, 1, 20, USER);
        MyTaskAction action = action(page.items().get(0), "annotate");

        assertFalse(action.enabled());
        assertTrue(action.reason().contains("标注已锁定"));
    }

    @Test
    @DisplayName("AC-05 已完成任务显示结果和导出入口")
    void completedTaskShowsResultAndExport() {
        Task task = task("T5", "已完成任务", "U2", "completed");
        List<TaskMember> membership = List.of(member("T5", "U1", "annotator"));
        List<TaskMember> allMembers = List.of(
                member("T5", "U2", "creator"),
                member("T5", "U1", "annotator"),
                member("T5", "U3", "adjudicator"));
        when(taskMemberRepository.selectList(any())).thenReturn(membership, allMembers);
        when(taskRepository.selectCount(any())).thenReturn(1L);
        when(taskRepository.selectList(any())).thenReturn(List.of(task));
        when(documentStageRepository.selectList(any())).thenReturn(List.of());
        when(userQueryService.findNormalUsersByIds(any())).thenReturn(users());

        MyTaskPage page = service.listMyTasks(null, 1, 20, USER);
        MyTaskItem item = page.items().get(0);

        assertEquals("全部文书已完成 · 结果已冻结", item.stageSummary());
        assertTrue(action(item, "result").enabled());
        assertTrue(action(item, "export").enabled());
        assertFalse(item.actions().stream().anyMatch(action -> "annotate".equals(action.key())));
    }

    @Test
    @DisplayName("AC-05 专家未移交时裁定入口置灰")
    void expertWithoutTransferIsDisabled() {
        Task task = task("T6", "专家待办", "U2", "in_progress");
        List<TaskMember> membership = List.of(member("T6", "U1", "expert"));
        List<TaskMember> allMembers = List.of(
                member("T6", "U2", "creator"),
                member("T6", "U1", "expert"),
                member("T6", "U3", "adjudicator"));
        when(taskMemberRepository.selectList(any())).thenReturn(membership, allMembers);
        when(taskRepository.selectCount(any())).thenReturn(1L);
        when(taskRepository.selectList(any())).thenReturn(List.of(task));
        when(documentStageRepository.selectList(any()))
                .thenReturn(List.of(stage("T6", "D1", "cutting", "pending_adjudication")));
        when(userQueryService.findNormalUsersByIds(any())).thenReturn(users());

        MyTaskPage page = service.listMyTasks(null, 1, 20, USER);
        MyTaskAction action = action(page.items().get(0), "adjudicate");

        assertFalse(action.enabled());
        assertTrue(action.reason().contains("尚未收到裁定移交"));
    }

    @Test
    @DisplayName("011 AC-08 专家在移交后看到可进入的裁定入口与裁定记录标识")
    void expertSeesTransferredAdjudication() {
        Task task = task("T7", "专家接手", "U2", "in_progress");
        List<TaskMember> membership = List.of(member("T7", "U1", "expert"));
        List<TaskMember> allMembers = List.of(
                member("T7", "U2", "creator"),
                member("T7", "U3", "annotator"),
                member("T7", "U1", "expert"),
                member("T7", "U4", "adjudicator"));
        when(taskMemberRepository.selectList(any())).thenReturn(membership, allMembers);
        when(taskRepository.selectCount(any())).thenReturn(1L);
        when(taskRepository.selectList(any())).thenReturn(List.of(task));
        when(documentStageRepository.selectList(any()))
                .thenReturn(List.of(stage("T7", "D1", "cutting", "adjudicating")));
        when(userQueryService.findNormalUsersByIds(any())).thenReturn(users());
        when(adjudicationTaskStateQuery.findActiveDraft("T7", "D1", "cutting"))
                .thenReturn(Optional.of(new AdjudicationTaskState(
                        "A1", "T7", "D1", "cutting", "draft", "U4", "U1")));

        MyTaskAction action = action(service.listMyTasks(null, 1, 20, USER).items().get(0), "adjudicate");

        assertTrue(action.enabled());
        assertEquals("A1", action.adjudicationId());
        assertEquals("cutting", action.stage());
        assertEquals("D1", action.docId());
    }

    @Test
    @DisplayName("011 AC-08 原裁定者在移交后裁定入口置灰")
    void adjudicatorDisabledAfterTransfer() {
        Task task = task("T8", "原裁定者", "U2", "in_progress");
        List<TaskMember> membership = List.of(member("T8", "U1", "adjudicator"));
        List<TaskMember> allMembers = List.of(
                member("T8", "U2", "creator"),
                member("T8", "U3", "annotator"),
                member("T8", "U1", "adjudicator"),
                member("T8", "U4", "expert"));
        when(taskMemberRepository.selectList(any())).thenReturn(membership, allMembers);
        when(taskRepository.selectCount(any())).thenReturn(1L);
        when(taskRepository.selectList(any())).thenReturn(List.of(task));
        when(documentStageRepository.selectList(any()))
                .thenReturn(List.of(stage("T8", "D1", "cutting", "adjudicating")));
        when(userQueryService.findNormalUsersByIds(any())).thenReturn(users());
        when(adjudicationTaskStateQuery.findActiveDraft("T8", "D1", "cutting"))
                .thenReturn(Optional.of(new AdjudicationTaskState(
                        "A2", "T8", "D1", "cutting", "draft", "U1", "U4")));

        MyTaskAction action = action(service.listMyTasks(null, 1, 20, USER).items().get(0), "adjudicate");

        assertFalse(action.enabled());
        assertTrue(action.reason().contains("移交专家"));
    }

    @Test
    @DisplayName("011 AC-02 被打回标注员看到可读批注入口")
    void annotatorSeesRejectedCommentsAction() {
        Task task = task("T9", "打回任务", "U2", "in_progress");
        List<TaskMember> membership = List.of(member("T9", "U1", "annotator"));
        List<TaskMember> allMembers = List.of(
                member("T9", "U2", "creator"),
                member("T9", "U1", "annotator"),
                member("T9", "U3", "adjudicator"));
        when(taskMemberRepository.selectList(any())).thenReturn(membership, allMembers);
        when(taskRepository.selectCount(any())).thenReturn(1L);
        when(taskRepository.selectList(any())).thenReturn(List.of(task));
        when(documentStageRepository.selectList(any()))
                .thenReturn(List.of(stage("T9", "D1", "cutting", "annotating")));
        when(userQueryService.findNormalUsersByIds(any())).thenReturn(users());
        when(adjudicationTaskStateQuery.findLatestRejected("T9", "D1", "cutting"))
                .thenReturn(Optional.of(new AdjudicationTaskState(
                        "A3", "T9", "D1", "cutting", "rejected", "U3", null)));

        MyTaskItem item = service.listMyTasks(null, 1, 20, USER).items().get(0);
        MyTaskAction action = action(item, "comments");

        assertTrue(action.enabled());
        assertEquals("A3", action.adjudicationId());
        assertTrue(action(item, "annotate").enabled());
        assertTrue(item.stageSummary().contains("已打回（待重新标注）"));
    }

    @Test
    @DisplayName("AC-07 分页参数校验与空结果分页元数据")
    void validatesQueryParameters() {
        ApiException pageZero = assertThrows(ApiException.class,
                () -> service.listMyTasks(null, 0, 20, USER));
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, pageZero.getStatus());

        ApiException pageSizeTooLarge = assertThrows(ApiException.class,
                () -> service.listMyTasks(null, 1, 101, USER));
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, pageSizeTooLarge.getStatus());

        ApiException qTooLong = assertThrows(ApiException.class,
                () -> service.listManagedTasks("x".repeat(129), 1, 20, ADMIN));
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, qTooLong.getStatus());
    }

    private MyTaskAction action(MyTaskItem item, String key) {
        return item.actions().stream().filter(action -> key.equals(action.key())).findFirst().orElseThrow();
    }

    private static Task task(String id, String name, String creatorId, String status) {
        Task task = new Task();
        task.setId(id);
        task.setName(name);
        task.setCreatorId(creatorId);
        task.setGuideId("G1");
        task.setStatus(status);
        task.setCreatedAt(NOW);
        task.setUpdatedAt(NOW);
        return task;
    }

    private static TaskMember member(String taskId, String userId, String role) {
        TaskMember member = new TaskMember();
        member.setId("M-" + taskId + "-" + userId + "-" + role);
        member.setTaskId(taskId);
        member.setUserId(userId);
        member.setRole(role);
        member.setCreatedAt(NOW);
        return member;
    }

    private static DocumentStage stage(String taskId, String docId, String stage, String status) {
        DocumentStage stageEntity = new DocumentStage();
        stageEntity.setId("S-" + taskId + "-" + docId + "-" + stage);
        stageEntity.setTaskId(taskId);
        stageEntity.setDocId(docId);
        stageEntity.setStage(stage);
        stageEntity.setStageStatus(status);
        return stageEntity;
    }

    private static Map<String, AssignableUser> users() {
        return Map.of(
                "U1", new AssignableUser("U1", "user01", "创建者甲", false),
                "U2", new AssignableUser("U2", "user02", "成员乙", false),
                "U3", new AssignableUser("U3", "user03", "成员丙", false),
                "ADMIN1", new AssignableUser("ADMIN1", "admin", "管理员", false));
    }
}

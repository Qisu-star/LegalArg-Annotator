package com.legalarg.annotator.modules.task.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.guide.application.GuideService;
import com.legalarg.annotator.modules.task.dto.CreateTaskDocument;
import com.legalarg.annotator.modules.task.dto.CreateTaskRequest;
import com.legalarg.annotator.modules.task.dto.CreateTaskResponse;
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
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
class TaskServiceTest {

    private static final CurrentUser CREATOR =
            new CurrentUser("U00000000000000000000000000", "creator", "normal", List.of());
    private static final CurrentUser ADMIN =
            new CurrentUser("U00000000000000000000000099", "admin", "admin", List.of());

    @Mock
    private TaskRepository taskRepository;
    @Mock
    private TaskMemberRepository taskMemberRepository;
    @Mock
    private DocumentRepository documentRepository;
    @Mock
    private DocumentStageRepository documentStageRepository;
    @Mock
    private UserQueryService userQueryService;
    @Mock
    private GuideService guideService;
    @InjectMocks
    private TaskService taskService;

    @Test
    @DisplayName("AC-04 合法创建写入任务、成员、文书和切割阶段")
    void createsTaskWithMembersDocumentsAndStages() {
        when(userQueryService.findNormalUsersByIds(any())).thenReturn(users("U1", "U2", "U3", null));
        CreateTaskRequest request = request("U1", "U2", "U3", null, List.of(document("文书一")));

        CreateTaskResponse response = taskService.create(request, CREATOR);

        ArgumentCaptor<Task> taskCaptor = ArgumentCaptor.forClass(Task.class);
        verify(taskRepository).insert(taskCaptor.capture());
        Task task = taskCaptor.getValue();
        assertEquals("in_progress", task.getStatus());
        assertEquals(CREATOR.id(), task.getCreatorId());
        assertEquals("G1", task.getGuideId());
        assertEquals(response.id(), task.getId());
        assertEquals("任务", response.name());
        assertEquals(1, response.documents().size());
        assertEquals("cutting", response.documents().get(0).stage());
        assertEquals("annotating", response.documents().get(0).stageStatus());
        assertTrue(response.warnings().isEmpty());

        ArgumentCaptor<TaskMember> memberCaptor = ArgumentCaptor.forClass(TaskMember.class);
        verify(taskMemberRepository, org.mockito.Mockito.times(4)).insert(memberCaptor.capture());
        List<String> roles = memberCaptor.getAllValues().stream().map(TaskMember::getRole).toList();
        assertTrue(roles.contains("creator"));
        assertEquals(2, roles.stream().filter("annotator"::equals).count());
        assertEquals(1, roles.stream().filter("adjudicator"::equals).count());
        assertEquals(0, roles.stream().filter("expert"::equals).count());

        ArgumentCaptor<Document> documentCaptor = ArgumentCaptor.forClass(Document.class);
        verify(documentRepository).insert(documentCaptor.capture());
        assertEquals("文书一", documentCaptor.getValue().getName());
        assertEquals(0, documentCaptor.getValue().getSortOrder());

        ArgumentCaptor<DocumentStage> stageCaptor = ArgumentCaptor.forClass(DocumentStage.class);
        verify(documentStageRepository).insert(stageCaptor.capture());
        assertEquals("cutting", stageCaptor.getValue().getStage());
        assertEquals("annotating", stageCaptor.getValue().getStageStatus());
        verify(guideService).markUsed("G1");
    }

    @Test
    @DisplayName("AC-06 标注员兼裁定者可以创建但返回警告")
    void warnsWhenAdjudicatorAlsoAnnotates() {
        when(userQueryService.findNormalUsersByIds(any())).thenReturn(users("U1", "U2", "U3", null));
        CreateTaskRequest request = request("U1", "U2", "U1", null, List.of(document("文书一")));

        CreateTaskResponse response = taskService.create(request, CREATOR);

        assertEquals(1, response.warnings().size());
        assertTrue(response.warnings().get(0).contains("裁定者同时"));
    }

    @Test
    @DisplayName("AC-06 重复标注员且没有第二名不同用户时拒绝")
    void rejectsDuplicateAnnotatorsWithoutSecondDistinctUser() {
        ApiException exception = assertThrows(ApiException.class,
                () -> taskService.create(request("U1", "U1", "U2", null, List.of(document("文书一"))), CREATOR));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
        verifyNoInteractions(taskRepository, taskMemberRepository, documentRepository, documentStageRepository,
                userQueryService, guideService);
    }

    @Test
    @DisplayName("AC-05 标注员少于两名时拒绝且不标记指南")
    void rejectsTooFewAnnotators() {
        ApiException exception = assertThrows(ApiException.class,
                () -> taskService.create(request("U1", null, "U2", null, List.of(document("文书一"))), CREATOR));

        assertEquals("VALIDATION_FAILED", exception.getCode());
        verify(guideService, never()).markUsed(any());
        verifyNoInteractions(taskRepository);
    }

    @Test
    @DisplayName("AC-05 不存在或管理员成员被拒绝")
    void rejectsUnknownOrNonAssignableMember() {
        when(userQueryService.findNormalUsersByIds(any())).thenReturn(users("U1", "U3", null, null));

        ApiException exception = assertThrows(ApiException.class,
                () -> taskService.create(request("U1", "U2", "U3", null, List.of(document("文书一"))), CREATOR));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
        verifyNoInteractions(taskRepository, taskMemberRepository, documentRepository, documentStageRepository);
        verify(guideService, never()).markUsed(any());
    }

    @Test
    @DisplayName("AC-05 专家不具备专家权限位时拒绝")
    void rejectsNonExpertExpert() {
        when(userQueryService.findNormalUsersByIds(any())).thenReturn(users("U1", "U2", "U3", false));

        ApiException exception = assertThrows(ApiException.class,
                () -> taskService.create(request("U1", "U2", "U3", "U3", List.of(document("文书一"))), CREATOR));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
        verifyNoInteractions(taskRepository);
        verify(guideService, never()).markUsed(any());
    }

    @Test
    @DisplayName("AC-05 所选指南不存在时返回 422 且不创建任务")
    void rejectsMissingGuide() {
        when(userQueryService.findNormalUsersByIds(any())).thenReturn(users("U1", "U2", "U3", null));
        when(guideService.getGuide("G1"))
                .thenThrow(new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "指南不存在"));

        ApiException exception = assertThrows(ApiException.class,
                () -> taskService.create(request("U1", "U2", "U3", null, List.of(document("文书一"))), CREATOR));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
        verifyNoInteractions(taskRepository, taskMemberRepository, documentRepository, documentStageRepository);
        verify(guideService, never()).markUsed(any());
    }

    @Test
    @DisplayName("AC-07 多文书各自创建独立阶段记录")
    void createsIndependentStageForEachDocument() {
        when(userQueryService.findNormalUsersByIds(any())).thenReturn(users("U1", "U2", "U3", null));
        CreateTaskRequest request = request(
                "U1", "U2", "U3", null, List.of(document("文书一"), document("文书二")));

        CreateTaskResponse response = taskService.create(request, CREATOR);

        assertEquals(2, response.documents().size());
        verify(documentRepository, org.mockito.Mockito.times(2)).insert(any(Document.class));
        verify(documentStageRepository, org.mockito.Mockito.times(2)).insert(any(DocumentStage.class));
        ArgumentCaptor<Document> captor = ArgumentCaptor.forClass(Document.class);
        verify(documentRepository, org.mockito.Mockito.times(2)).insert(captor.capture());
        assertEquals(List.of(0, 1), captor.getAllValues().stream().map(Document::getSortOrder).toList());
    }

    @Test
    @DisplayName("AC-08 裁判理由范围非法时拒绝")
    void rejectsInvalidReasoningRange() {
        CreateTaskDocument invalid = new CreateTaskDocument("文书一", "本院认为，被告违约。", 8, 4);

        ApiException exception = assertThrows(ApiException.class,
                () -> taskService.create(request("U1", "U2", "U3", null, List.of(invalid)), CREATOR));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
        verifyNoInteractions(taskRepository, userQueryService, guideService);
    }

    @Test
    @DisplayName("BR-01 系统管理员不可创建任务")
    void rejectsAdmin() {
        ApiException exception = assertThrows(ApiException.class,
                () -> taskService.create(request("U1", "U2", "U3", null, List.of(document("文书一"))), ADMIN));

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatus());
        verifyNoInteractions(taskRepository, taskMemberRepository, documentRepository, documentStageRepository,
                userQueryService, guideService);
    }

    @Test
    @DisplayName("BR-01 未登录不可创建任务")
    void rejectsAnonymous() {
        ApiException exception = assertThrows(ApiException.class,
                () -> taskService.create(request("U1", "U2", "U3", null, List.of(document("文书一"))), null));

        assertEquals(HttpStatus.UNAUTHORIZED, exception.getStatus());
    }

    private static CreateTaskRequest request(
            String annotator1, String annotator2, String adjudicator, String expert, List<CreateTaskDocument> documents) {
        List<String> annotators = annotator2 == null ? List.of(annotator1) : List.of(annotator1, annotator2);
        return new CreateTaskRequest("任务", "G1", documents, annotators, adjudicator, expert);
    }

    private static CreateTaskDocument document(String name) {
        String fullText = "本院认为，被告违约。";
        return new CreateTaskDocument(name, fullText, 0, fullText.length());
    }

    /**
     * 构造用户映射：fourth 参数为 expertEligible；uid 列表为 null 时跳过该用户。
     */
    private static Map<String, AssignableUser> users(
            String user1, String user2, String user3, Boolean expertEligible) {
        java.util.LinkedHashMap<String, AssignableUser> result = new java.util.LinkedHashMap<>();
        if (user1 != null) {
            result.put(user1, new AssignableUser(user1, user1, null, false));
        }
        if (user2 != null) {
            result.put(user2, new AssignableUser(user2, user2, null, false));
        }
        if (user3 != null) {
            result.put(user3, new AssignableUser(user3, user3, null, Boolean.TRUE.equals(expertEligible)));
        }
        return result;
    }
}

package com.legalarg.annotator.modules.task.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.modules.task.dto.TaskStageAccess;
import com.legalarg.annotator.modules.task.entity.Document;
import com.legalarg.annotator.modules.task.entity.DocumentStage;
import com.legalarg.annotator.modules.task.entity.Task;
import com.legalarg.annotator.modules.task.entity.TaskMember;
import com.legalarg.annotator.modules.task.repository.DocumentRepository;
import com.legalarg.annotator.modules.task.repository.DocumentStageRepository;
import com.legalarg.annotator.modules.task.repository.TaskMemberRepository;
import com.legalarg.annotator.modules.task.repository.TaskRepository;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class TaskStageGatewayTest {

    private final TaskRepository taskRepository = mock(TaskRepository.class);
    private final TaskMemberRepository taskMemberRepository = mock(TaskMemberRepository.class);
    private final DocumentRepository documentRepository = mock(DocumentRepository.class);
    private final DocumentStageRepository documentStageRepository = mock(DocumentStageRepository.class);
    private final TaskStageGateway gateway = new TaskStageGateway(
            taskRepository, taskMemberRepository, documentRepository, documentStageRepository);

    @Test
    @DisplayName("006 AC-03 非本任务标注员不可访问，任务不存在返回 404")
    void requiresAnnotatorRole() {
        when(taskMemberRepository.selectCount(any())).thenReturn(0L);
        when(taskRepository.selectById("T1")).thenReturn(new Task());
        ApiException forbidden = assertThrows(ApiException.class,
                () -> gateway.requireAnnotatorRole("T1", "U9"));
        assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatus());

        when(taskRepository.selectById("missing")).thenReturn(null);
        ApiException notFound = assertThrows(ApiException.class,
                () -> gateway.requireAnnotatorRole("missing", "U9"));
        assertEquals(HttpStatus.NOT_FOUND, notFound.getStatus());
    }

    @Test
    @DisplayName("006/007 返回当前切割阶段、文书范围与全部标注员")
    void returnsCurrentStageContext() {
        when(taskMemberRepository.selectCount(any())).thenReturn(1L);
        when(taskRepository.selectById("T1")).thenReturn(task("G1"));
        Document document = document();
        when(documentRepository.selectById("D1")).thenReturn(document);
        DocumentStage cutting = stage("S1", "D1", "cutting", "annotating");
        when(documentStageRepository.selectOne(any())).thenReturn(cutting);
        when(documentStageRepository.selectList(any())).thenReturn(List.of(cutting));
        when(taskMemberRepository.selectList(any())).thenReturn(List.of(member("U1"), member("U2")));

        TaskStageAccess access = gateway.getAnnotatorStage("T1", "D1", "cutting", "U1", false);

        assertEquals("S1", access.stageRowId());
        assertEquals("cutting", access.stage());
        assertEquals("annotating", access.stageStatus());
        assertEquals("裁判理由文本", access.fullText());
        assertEquals(1, access.reasoningStart());
        assertEquals(5, access.reasoningEnd());
        assertEquals(List.of("U1", "U2"), access.annotatorIds());
        assertEquals("G1", access.guideId());
    }

    @Test
    @DisplayName("006 BR-03 非当前阶段返回 409 STAGE_MISMATCH")
    void rejectsNonCurrentStage() {
        when(taskMemberRepository.selectCount(any())).thenReturn(1L);
        when(taskRepository.selectById("T1")).thenReturn(task("G1"));
        when(documentRepository.selectById("D1")).thenReturn(document());
        DocumentStage cutting = stage("S1", "D1", "cutting", "completed");
        DocumentStage element = stage("S2", "D1", "element", "annotating");
        when(documentStageRepository.selectOne(any())).thenReturn(cutting);
        when(documentStageRepository.selectList(any())).thenReturn(List.of(cutting, element));
        when(taskMemberRepository.selectList(any())).thenReturn(List.of(member("U1")));

        ApiException exception = assertThrows(ApiException.class,
                () -> gateway.getAnnotatorStage("T1", "D1", "cutting", "U1", false));

        assertEquals("STAGE_MISMATCH", exception.getCode());
    }

    @Test
    @DisplayName("006 BR-03 文书不属于任务时返回 404")
    void rejectsDocumentFromOtherTask() {
        when(taskMemberRepository.selectCount(any())).thenReturn(1L);
        when(taskRepository.selectById("T1")).thenReturn(task("G1"));
        Document document = document();
        document.setTaskId("T2");
        when(documentRepository.selectById("D1")).thenReturn(document);

        ApiException exception = assertThrows(ApiException.class,
                () -> gateway.getAnnotatorStage("T1", "D1", "cutting", "U1", false));

        assertEquals(HttpStatus.NOT_FOUND, exception.getStatus());
        verifyNoInteractions(documentStageRepository);
    }

    private static Task task(String guideId) {
        Task task = new Task();
        task.setId("T1");
        task.setGuideId(guideId);
        return task;
    }

    private static Document document() {
        Document document = new Document();
        document.setId("D1");
        document.setTaskId("T1");
        document.setName("文书");
        document.setFullText("裁判理由文本");
        document.setReasoningStart(1);
        document.setReasoningEnd(5);
        return document;
    }

    private static DocumentStage stage(String id, String docId, String stage, String status) {
        DocumentStage stageEntity = new DocumentStage();
        stageEntity.setId(id);
        stageEntity.setTaskId("T1");
        stageEntity.setDocId(docId);
        stageEntity.setStage(stage);
        stageEntity.setStageStatus(status);
        stageEntity.setStageLocked(false);
        return stageEntity;
    }

    private static TaskMember member(String userId) {
        TaskMember member = new TaskMember();
        member.setTaskId("T1");
        member.setUserId(userId);
        member.setRole("annotator");
        return member;
    }
}

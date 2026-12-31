package com.legalarg.annotator.modules.annotation.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.annotation.dto.AnnotationDraftView;
import com.legalarg.annotator.modules.annotation.dto.AnnotationMineResponse;
import com.legalarg.annotator.modules.annotation.dto.AnnotationSubmitResponse;
import com.legalarg.annotator.modules.annotation.dto.CuttingDraftRequest;
import com.legalarg.annotator.modules.annotation.dto.CuttingSubmitRequest;
import com.legalarg.annotator.modules.annotation.dto.CuttingUnitRequest;
import com.legalarg.annotator.modules.annotation.dto.CuttingUnitView;
import com.legalarg.annotator.modules.annotation.entity.AnnotationDraft;
import com.legalarg.annotator.modules.annotation.entity.AnnotationSlot;
import com.legalarg.annotator.modules.annotation.entity.CuttingUnit;
import com.legalarg.annotator.modules.annotation.entity.CuttingVersion;
import com.legalarg.annotator.modules.annotation.entity.RequestIdempotency;
import com.legalarg.annotator.modules.annotation.repository.AnnotationDraftRepository;
import com.legalarg.annotator.modules.annotation.repository.AnnotationSlotRepository;
import com.legalarg.annotator.modules.annotation.repository.CuttingUnitRepository;
import com.legalarg.annotator.modules.annotation.repository.CuttingVersionRepository;
import com.legalarg.annotator.modules.annotation.repository.RequestIdempotencyRepository;
import com.legalarg.annotator.modules.task.application.TaskStageGateway;
import com.legalarg.annotator.modules.task.dto.TaskStageAccess;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;

class AnnotationServiceTest {

    private static final CurrentUser USER =
            new CurrentUser("U1", "user01", "normal", List.of());
    private static final CurrentUser ADMIN =
            new CurrentUser("ADMIN1", "admin", "admin", List.of());
    private static final String TASK = "T1";
    private static final String DOC = "D1";
    private static final String STAGE = "cutting";
    private static final String FULL_TEXT = "理由文本";

    private final TaskStageGateway gateway = mock(TaskStageGateway.class);
    private final AnnotationDraftRepository draftRepository = mock(AnnotationDraftRepository.class);
    private final AnnotationSlotRepository slotRepository = mock(AnnotationSlotRepository.class);
    private final CuttingVersionRepository versionRepository = mock(CuttingVersionRepository.class);
    private final CuttingUnitRepository unitRepository = mock(CuttingUnitRepository.class);
    private final RequestIdempotencyRepository idempotencyRepository = mock(RequestIdempotencyRepository.class);
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final AnnotationService service = new AnnotationService(
            gateway, draftRepository, slotRepository, versionRepository,
            unitRepository, idempotencyRepository, objectMapper);

    @Test
    @DisplayName("AC-01 首次进入返回空草稿/空版本且文档信息可用")
    void returnsEmptyStateForFirstEntry() {
        stubAccess("annotating", false);

        AnnotationMineResponse response = service.getMyState(TASK, DOC, STAGE, USER);

        assertEquals(TASK, response.taskId());
        assertEquals(DOC, response.docId());
        assertEquals("annotating", response.stageStatus());
        assertFalse(response.locked());
        assertTrue(response.writable());
        assertEquals(FULL_TEXT, response.document().fullText());
        assertEquals(0, response.document().reasoningStart());
        assertEquals(FULL_TEXT.length(), response.document().reasoningEnd());
        assertNull(response.draft());
        assertNull(response.currentVersion());
    }

    @Test
    @DisplayName("AC-07 裁定中阶段读取为只读且不可写")
    void returnsReadOnlyStateWhenLocked() {
        stubAccess("adjudicating", true);

        AnnotationMineResponse response = service.getMyState(TASK, DOC, STAGE, USER);

        assertTrue(response.locked());
        assertFalse(response.writable());
    }

    @Test
    @DisplayName("AC-01/AC-02 读取已保存草稿与当前有效版本")
    void returnsExistingDraftAndCurrentVersion() throws Exception {
        stubAccess("annotating", false);
        AnnotationDraft draft = new AnnotationDraft();
        draft.setContentJson(objectMapper.writeValueAsString(List.of(new CuttingUnitView(0, 2))));
        draft.setUpdatedAt(LocalDateTime.now());
        when(draftRepository.selectOne(any())).thenReturn(draft);
        AnnotationSlot slot = slot("V1");
        when(slotRepository.selectOne(any())).thenReturn(slot);
        CuttingVersion version = version("V1");
        when(versionRepository.selectById("V1")).thenReturn(version);
        when(unitRepository.selectList(any())).thenReturn(List.of(unit("V1", 0, 2, 1), unit("V1", 2, 4, 2)));

        AnnotationMineResponse response = service.getMyState(TASK, DOC, STAGE, USER);

        assertNotNull(response.draft());
        assertEquals(1, response.draft().units().size());
        assertEquals(0, response.draft().units().get(0).start());
        assertNotNull(response.currentVersion());
        assertEquals("V1", response.currentVersion().id());
        assertEquals(2, response.currentVersion().units().size());
        assertEquals(2, response.currentVersion().units().get(1).seq());
    }

    @Test
    @DisplayName("006 BR-03 草稿保存不完整结果且不产生版本")
    void savesIncompleteDraftWithoutVersion() {
        stubAccess("annotating", false);
        CuttingDraftRequest request = draftRequest(List.of(unitRequest(0, 2)));
        when(draftRepository.selectOne(any())).thenReturn(null);

        AnnotationDraftView response = service.saveDraft(TASK, DOC, STAGE, request, USER);

        assertEquals(1, response.units().size());
        ArgumentCaptor<AnnotationDraft> captor = ArgumentCaptor.forClass(AnnotationDraft.class);
        verify(draftRepository).insert(captor.capture());
        assertEquals("U1", captor.getValue().getAuthorId());
        verifyNoInteractions(versionRepository, unitRepository, slotRepository);
    }

    @Test
    @DisplayName("006 BR-03 草稿结构非法返回 422 且不写入")
    void rejectsInvalidDraft() {
        stubAccess("annotating", false);
        CuttingDraftRequest request = draftRequest(List.of(unitRequest(0, 5)));

        ApiException exception = assertThrows(ApiException.class,
                () -> service.saveDraft(TASK, DOC, STAGE, request, USER));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
        verifyNoInteractions(draftRepository, versionRepository, unitRepository, slotRepository);
    }

    @Test
    @DisplayName("006 AC-07 裁定开始后保存草稿返回 409 STAGE_LOCKED")
    void rejectsDraftWhenLocked() {
        stubAccess("adjudicating", false);
        CuttingDraftRequest request = draftRequest(List.of(unitRequest(0, 2)));

        ApiException exception = assertThrows(ApiException.class,
                () -> service.saveDraft(TASK, DOC, STAGE, request, USER));

        assertEquals("STAGE_LOCKED", exception.getCode());
        verifyNoInteractions(draftRepository, versionRepository, unitRepository, slotRepository);
    }

    @Test
    @DisplayName("007 AC-08 草稿/提交中的未知字段被拒绝")
    void rejectsUnknownFields() {
        CuttingSubmitRequest submit = submitRequest("REQ1", List.of(unitRequest(0, 2), unitRequest(2, 4)));
        submit.captureUnknown("elements", List.of());

        ApiException exception = assertThrows(ApiException.class,
                () -> service.submit(TASK, DOC, STAGE, submit, USER));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
        verifyNoInteractions(gateway, versionRepository, unitRepository, slotRepository);
    }

    @Test
    @DisplayName("AC-03/AC-07 管理员、无效阶段、未认证均被拒绝")
    void rejectsUnauthorizedAndUnsupportedStage() {
        CuttingDraftRequest request = draftRequest(List.of());

        ApiException admin = assertThrows(ApiException.class,
                () -> service.saveDraft(TASK, DOC, STAGE, request, ADMIN));
        assertEquals(HttpStatus.FORBIDDEN, admin.getStatus());

        ApiException anonymous = assertThrows(ApiException.class,
                () -> service.saveDraft(TASK, DOC, STAGE, request, null));
        assertEquals(HttpStatus.UNAUTHORIZED, anonymous.getStatus());

        ApiException stage = assertThrows(ApiException.class,
                () -> service.saveDraft(TASK, DOC, "element", request, USER));
        assertEquals("STAGE_MISMATCH", stage.getCode());
        verifyNoInteractions(gateway, versionRepository, unitRepository, slotRepository);
    }

    @Test
    @DisplayName("AC-04/AC-06 提交合法切割版本，部分标注员提交时阶段仍为标注中")
    void submitsCuttingVersionWhenNotAllAnnotatorsSubmitted() {
        stubAccess("annotating", false, List.of("U1", "U2"));
        stubIdempotency(null);
        CuttingSubmitRequest request = submitRequest(
                "REQ1", List.of(unitRequest(0, 2), unitRequest(2, 4)));
        when(slotRepository.selectOne(any())).thenReturn(null);
        when(slotRepository.selectList(any())).thenReturn(List.of(slot("V1")));

        AnnotationSubmitResponse response = service.submit(TASK, DOC, STAGE, request, USER);

        assertEquals("annotating", response.stageStatus());
        assertNotNull(response.versionId());
        ArgumentCaptor<CuttingVersion> versionCaptor = ArgumentCaptor.forClass(CuttingVersion.class);
        verify(versionRepository).insert(versionCaptor.capture());
        assertEquals("submitted", versionCaptor.getValue().getStatus());
        assertEquals(DOC, versionCaptor.getValue().getDocId());
        verify(unitRepository, org.mockito.Mockito.times(2)).insert(any(CuttingUnit.class));
        ArgumentCaptor<CuttingUnit> unitCaptor = ArgumentCaptor.forClass(CuttingUnit.class);
        verify(unitRepository, org.mockito.Mockito.times(2)).insert(unitCaptor.capture());
        assertEquals(List.of(1, 2), unitCaptor.getAllValues().stream().map(CuttingUnit::getSeq).toList());
        verify(slotRepository).insert(any(AnnotationSlot.class));
        verify(gateway, never()).transitStageStatus(anyString(), anyString(), anyString());
    }

    @Test
    @DisplayName("AC-06/AC-07 全部标注员提交后阶段推进为待裁定")
    void transitionsToPendingWhenAllAnnotatorsSubmitted() {
        stubAccess("annotating", false, List.of("U1", "U2"));
        stubIdempotency(null);
        CuttingSubmitRequest request = submitRequest("REQ2", List.of(unitRequest(0, 2), unitRequest(2, 4)));
        when(slotRepository.selectOne(any())).thenReturn(null);
        when(slotRepository.selectList(any())).thenReturn(List.of(slot("V1", "U1"), slot("V2", "U2")));
        when(gateway.transitStageStatus("S1", "annotating", "pending_adjudication")).thenReturn(true);

        AnnotationSubmitResponse response = service.submit(TASK, DOC, STAGE, request, USER);

        assertEquals("pending_adjudication", response.stageStatus());
        verify(gateway).transitStageStatus("S1", "annotating", "pending_adjudication");
    }

    @Test
    @DisplayName("AC-05 连续提交产生新版本并更新当前有效版本，旧版本保留")
    void consecutiveSubmitsAppendVersionsAndUpdateSlot() {
        stubAccess("annotating", false, List.of("U1", "U2"));
        stubIdempotency(null);
        AnnotationSlot existing = slot("V0");
        when(slotRepository.selectOne(any())).thenReturn(null, existing);
        when(slotRepository.selectList(any())).thenReturn(List.of(slot("V1")));

        AnnotationSubmitResponse first = service.submit(
                TASK, DOC, STAGE,
                submitRequest("REQ10", List.of(unitRequest(0, 2), unitRequest(2, 4))), USER);
        AnnotationSubmitResponse second = service.submit(
                TASK, DOC, STAGE,
                submitRequest("REQ11", List.of(unitRequest(0, 2), unitRequest(2, 4))), USER);

        org.junit.jupiter.api.Assertions.assertNotEquals(first.versionId(), second.versionId());
        verify(versionRepository, org.mockito.Mockito.times(2)).insert(any(CuttingVersion.class));
        verify(slotRepository).insert(any(AnnotationSlot.class));
        verify(slotRepository).updateById(existing);
    }

    @Test
    @DisplayName("006 AC-07 裁定锁定后提交返回 409 且不产生版本")
    void rejectsSubmitWhenLocked() {
        stubAccess("adjudicating", true, List.of("U1"));
        stubIdempotency(null);
        CuttingSubmitRequest request = submitRequest("REQ3", List.of(unitRequest(0, 2), unitRequest(2, 4)));

        ApiException exception = assertThrows(ApiException.class,
                () -> service.submit(TASK, DOC, STAGE, request, USER));

        assertEquals("STAGE_LOCKED", exception.getCode());
        verifyNoInteractions(versionRepository, unitRepository, slotRepository);
    }

    @Test
    @DisplayName("AC-10 提交不完整切割结果返回 422 且不产生版本")
    void rejectsLossySubmit() {
        stubAccess("annotating", false, List.of("U1", "U2"));
        stubIdempotency(null);
        CuttingSubmitRequest request = submitRequest("REQ4", List.of(unitRequest(0, 2)));

        ApiException exception = assertThrows(ApiException.class,
                () -> service.submit(TASK, DOC, STAGE, request, USER));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
        verifyNoInteractions(versionRepository, unitRepository, slotRepository);
    }

    @Test
    @DisplayName("AC-09 同一 requestId 重放返回首次结果且不新增版本")
    void replaysIdempotentSubmit() throws Exception {
        AnnotationSubmitResponse original =
                new AnnotationSubmitResponse("V1", "pending_adjudication", "2026-12-31T14:00:00");
        RequestIdempotency record = new RequestIdempotency();
        record.setId("IDEMP1");
        record.setOperation("006:submit:T1:D1:cutting");
        record.setRequestId("REQ5");
        record.setExpiresAt(LocalDateTime.now().plusMinutes(10));
        record.setResponseJson(objectMapper.writeValueAsString(original));
        when(idempotencyRepository.selectOne(any())).thenReturn(record);

        CuttingSubmitRequest request = submitRequest("REQ5", List.of(unitRequest(0, 2), unitRequest(2, 4)));
        AnnotationSubmitResponse response = service.submit(TASK, DOC, STAGE, request, USER);

        assertEquals("V1", response.versionId());
        assertEquals("pending_adjudication", response.stageStatus());
        verifyNoInteractions(versionRepository, unitRepository, slotRepository);
        verify(gateway, never()).getAnnotatorStage(anyString(), anyString(), anyString(), anyString(), anyBoolean());
    }

    @Test
    @DisplayName("AC-03 请求缺少 requestId 返回 422")
    void requiresRequestId() {
        CuttingSubmitRequest request = submitRequest(null, List.of(unitRequest(0, 2), unitRequest(2, 4)));

        ApiException exception = assertThrows(ApiException.class,
                () -> service.submit(TASK, DOC, STAGE, request, USER));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
        verifyNoInteractions(gateway);
    }

    private void stubAccess(String status, boolean locked) {
        stubAccess(status, locked, List.of("U1", "U2"));
    }

    private void stubAccess(String status, boolean locked, List<String> annotators) {
        TaskStageAccess access = new TaskStageAccess(
                TASK, DOC, "文书", FULL_TEXT, 0, FULL_TEXT.length(), "S1", STAGE, status, locked, annotators);
        when(gateway.getAnnotatorStage(anyString(), anyString(), anyString(), anyString(), anyBoolean()))
                .thenReturn(access);
    }

    private void stubIdempotency(RequestIdempotency record) {
        when(idempotencyRepository.selectOne(any())).thenReturn(record);
    }

    private static CuttingUnitRequest unitRequest(int start, int end) {
        CuttingUnitRequest request = new CuttingUnitRequest();
        request.setStart(start);
        request.setEnd(end);
        return request;
    }

    private static CuttingDraftRequest draftRequest(List<CuttingUnitRequest> units) {
        CuttingDraftRequest request = new CuttingDraftRequest();
        request.setUnits(units);
        return request;
    }

    private static CuttingSubmitRequest submitRequest(String requestId, List<CuttingUnitRequest> units) {
        CuttingSubmitRequest request = new CuttingSubmitRequest();
        request.setRequestId(requestId);
        request.setUnits(units);
        return request;
    }

    private static AnnotationSlot slot(String versionId) {
        return slot(versionId, "U1");
    }

    private static AnnotationSlot slot(String versionId, String authorId) {
        AnnotationSlot slot = new AnnotationSlot();
        slot.setId("SLOT-" + versionId);
        slot.setTaskId(TASK);
        slot.setDocId(DOC);
        slot.setStage(STAGE);
        slot.setAuthorId(authorId);
        slot.setLatestVersionId(versionId);
        return slot;
    }

    private static CuttingVersion version(String id) {
        CuttingVersion version = new CuttingVersion();
        version.setId(id);
        version.setDocId(DOC);
        version.setAuthorId("U1");
        version.setStatus("submitted");
        version.setCreatedAt(LocalDateTime.now());
        return version;
    }

    private static CuttingUnit unit(String versionId, int start, int end, int seq) {
        CuttingUnit unit = new CuttingUnit();
        unit.setId("UNIT-" + seq);
        unit.setVersionId(versionId);
        unit.setStart(start);
        unit.setEnd(end);
        unit.setSeq(seq);
        return unit;
    }
}

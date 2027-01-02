package com.legalarg.annotator.modules.teaching.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalarg.annotator.common.annotation.PrecutBoundaryDeriver;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.guide.application.GuideService;
import com.legalarg.annotator.modules.guide.dto.GuideDetail;
import com.legalarg.annotator.modules.teaching.dto.HomeworkDetail;
import com.legalarg.annotator.modules.teaching.dto.HomeworkPublishRequest;
import com.legalarg.annotator.modules.teaching.dto.HomeworkResult;
import com.legalarg.annotator.modules.teaching.dto.HomeworkStats;
import com.legalarg.annotator.modules.teaching.dto.HomeworkSubmissionRequest;
import com.legalarg.annotator.modules.teaching.dto.HomeworkSummary;
import com.legalarg.annotator.modules.teaching.dto.TeachingAnswer;
import com.legalarg.annotator.modules.teaching.dto.TeachingDocumentInput;
import com.legalarg.annotator.modules.teaching.dto.TeachingElement;
import com.legalarg.annotator.modules.teaching.dto.TeachingRelation;
import com.legalarg.annotator.modules.teaching.dto.TeachingRelationOperand;
import com.legalarg.annotator.modules.teaching.entity.Homework;
import com.legalarg.annotator.modules.teaching.entity.Submission;
import com.legalarg.annotator.modules.teaching.repository.HomeworkRepository;
import com.legalarg.annotator.modules.teaching.repository.SubmissionRepository;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;

class TeachingServiceTest {

    private static final CurrentUser TEACHER =
            new CurrentUser("T1", "teacher01", "normal", List.of("teacher"));
    private static final CurrentUser TEACHER2 =
            new CurrentUser("T2", "teacher02", "normal", List.of("teacher"));
    private static final CurrentUser STUDENT =
            new CurrentUser("S1", "student01", "normal", List.of("student"));
    private static final CurrentUser STUDENT2 =
            new CurrentUser("S2", "student02", "normal", List.of("student"));
    private static final CurrentUser ADMIN =
            new CurrentUser("ADMIN1", "admin", "admin", List.of());
    private static final CurrentUser PLAIN =
            new CurrentUser("U1", "plain", "normal", List.of());
    private static final CurrentUser EXPERT =
            new CurrentUser("E1", "expert01", "normal", List.of("expert"));
    private static final CurrentUser DUAL =
            new CurrentUser("D1", "dual", "normal", List.of("teacher", "student"));
    private static final CurrentUser BOTH_PERMISSIONS_BUT_STUDENT_FIRST =
            new CurrentUser("D2", "dual2", "normal", List.of("student", "teacher"));

    private static final String FULL_TEXT = "前文。裁判理由第一句。第二句；第三句。结语";
    private static final int START = FULL_TEXT.indexOf("裁判理由");
    private static final int END = FULL_TEXT.indexOf("结语");
    private static final List<Integer> BOUNDARIES =
            PrecutBoundaryDeriver.deriveForRange(FULL_TEXT, START, END);
    private static final List<String> GUIDE_TAGS = List.of(
            "非命题要素", "命题要素", "支持（S）", "反对（A）", "组合（J）", "匹配（M）", "同一（I）");

    private final HomeworkRepository homeworkRepository = mock(HomeworkRepository.class);
    private final SubmissionRepository submissionRepository = mock(SubmissionRepository.class);
    private final TeachingSubmissionWriter submissionWriter = mock(TeachingSubmissionWriter.class);
    private final GuideService guideService = mock(GuideService.class);
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final TeachingService service = new TeachingService(
            homeworkRepository, submissionRepository, submissionWriter, guideService, objectMapper);

    // ---------- helpers ----------

    private static TeachingElement element(String key, int start, int end, String primary, String subType) {
        return new TeachingElement(key, start, end, primary, subType);
    }

    private static TeachingRelation relation(
            String key, String kind, TeachingRelationOperand... operands) {
        return new TeachingRelation(key, kind, List.of(operands));
    }

    private static TeachingRelationOperand elementRef(String key) {
        return new TeachingRelationOperand("element", key);
    }

    private static List<TeachingElement> referenceElements() {
        return List.of(
                element("e1", START, BOUNDARIES.get(0), "GM", "GM-L"),
                element("e2", BOUNDARIES.get(0), BOUNDARIES.get(1), "SM", "SM"));
    }

    private static TeachingAnswer elementReferenceAnswer() {
        return new TeachingAnswer(referenceElements(), List.of());
    }

    private static TeachingAnswer elementStudentAnswer() {
        return new TeachingAnswer(List.of(
                element("s1", START, BOUNDARIES.get(0), "GM", "GM-L"),
                element("s2", BOUNDARIES.get(1), END, "SF", null)), List.of());
    }

    private static TeachingAnswer relationReferenceAnswer() {
        return new TeachingAnswer(referenceElements(), List.of(
                relation("r1", "S", elementRef("e1"), elementRef("e2"))));
    }

    private String json(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }

    private GuideDetail guide() {
        return new GuideDetail(
                "G1", "法律论证结构标注指南", "v1.2", false, "admin",
                "2027-01-01T10:00:00", "摘要", "指南全文", GUIDE_TAGS);
    }

    private HomeworkPublishRequest elementPublishRequest() {
        return new HomeworkPublishRequest(
                "  违约责任要素练习  ",
                "element",
                "G1",
                new TeachingDocumentInput("合成文书", FULL_TEXT, START, END),
                elementReferenceAnswer());
    }

    private HomeworkPublishRequest relationPublishRequest() {
        return new HomeworkPublishRequest(
                "违约责任关系练习",
                "relation",
                "G1",
                new TeachingDocumentInput("合成文书", FULL_TEXT, START, END),
                relationReferenceAnswer());
    }

    private Homework homework(String type) {
        Homework homework = new Homework();
        homework.setId("H1");
        homework.setTitle("作业一");
        homework.setType(type);
        homework.setStatus("published");
        homework.setGuideId("G1");
        homework.setGuideName("法律论证结构标注指南");
        homework.setGuideVersion("v1.2");
        homework.setGuideTagsJson(json(GUIDE_TAGS));
        homework.setTeacherId("T1");
        homework.setDocumentName("合成文书");
        homework.setFullText(FULL_TEXT);
        homework.setReasoningStart(START);
        homework.setReasoningEnd(END);
        homework.setPrecutBoundariesJson(json(BOUNDARIES));
        if ("relation".equals(type)) {
            homework.setFixedElementsJson(json(referenceElements()));
            homework.setReferenceAnswerJson(json(relationReferenceAnswer()));
        } else {
            homework.setReferenceAnswerJson(json(elementReferenceAnswer()));
        }
        homework.setCreatedAt(LocalDateTime.of(2027, 1, 2, 10, 0));
        return homework;
    }

    private Submission submission(String studentId, String requestId, String score, LocalDateTime at) {
        Submission submission = new Submission();
        submission.setId("SUB-" + UUID.randomUUID());
        submission.setHomeworkId("H1");
        submission.setStudentId(studentId);
        submission.setAnswerJson(json(elementStudentAnswer()));
        submission.setScore(new BigDecimal(score));
        submission.setRequestId(requestId);
        submission.setSubmittedAt(at);
        return submission;
    }

    private static void assertApiError(
            HttpStatus status, String code, org.junit.jupiter.api.function.Executable action) {
        ApiException exception = assertThrows(ApiException.class, action);
        assertEquals(status, exception.getStatus());
        assertEquals(code, exception.getCode());
    }

    // ---------- publish ----------

    @Test
    @DisplayName("014 AC-02 发布命题作业：快照指南、派生预切边界并原子写入参考答案")
    void publishesElementHomework() throws Exception {
        when(guideService.getGuide("G1")).thenReturn(guide());
        ArgumentCaptor<Homework> captor = ArgumentCaptor.forClass(Homework.class);

        HomeworkDetail detail = service.publish(elementPublishRequest(), TEACHER);

        verify(homeworkRepository).insert(captor.capture());
        Homework saved = captor.getValue();
        assertEquals(26, saved.getId().length());
        assertEquals("published", saved.getStatus());
        assertEquals("违约责任要素练习", saved.getTitle());
        assertEquals("T1", saved.getTeacherId());
        assertEquals("法律论证结构标注指南", saved.getGuideName());
        assertEquals("v1.2", saved.getGuideVersion());
        assertNull(saved.getFixedElementsJson());
        assertEquals(BOUNDARIES, objectMapper.readValue(
                saved.getPrecutBoundariesJson(),
                objectMapper.getTypeFactory().constructCollectionType(List.class, Integer.class)));
        assertEquals(2, detail.referenceAnswer().elements().size());
        assertNotNull(detail.document().precutBoundaries());
        assertNull(detail.submitted());
        assertEquals("H1".length(), 2);
        assertTrue(detail.id().length() == 26);
    }

    @Test
    @DisplayName("014 AC-03 发布关系作业：保存固定要素集合与关系参考答案")
    void publishesRelationHomework() {
        when(guideService.getGuide("G1")).thenReturn(guide());
        ArgumentCaptor<Homework> captor = ArgumentCaptor.forClass(Homework.class);

        HomeworkDetail detail = service.publish(relationPublishRequest(), TEACHER);

        verify(homeworkRepository).insert(captor.capture());
        Homework saved = captor.getValue();
        assertNotNull(saved.getFixedElementsJson());
        assertEquals(2, detail.elements().size());
        assertEquals(1, detail.referenceAnswer().relations().size());
    }

    @Test
    @DisplayName("014 AC-03/AC-04/AC-09 非法类型、空要素、缺子类型、越界范围与悬空关系均 422 且不落库")
    void rejectsInvalidPublishRequests() {
        when(guideService.getGuide("G1")).thenReturn(guide());
        HomeworkPublishRequest badType = new HomeworkPublishRequest(
                "作业", "other", "G1",
                new TeachingDocumentInput("文书", FULL_TEXT, START, END),
                elementReferenceAnswer());
        assertApiError(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED",
                () -> service.publish(badType, TEACHER));

        HomeworkPublishRequest emptyElements = new HomeworkPublishRequest(
                "作业", "relation", "G1",
                new TeachingDocumentInput("文书", FULL_TEXT, START, END),
                new TeachingAnswer(List.of(), List.of()));
        assertApiError(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED",
                () -> service.publish(emptyElements, TEACHER));

        HomeworkPublishRequest missingSubType = new HomeworkPublishRequest(
                "作业", "element", "G1",
                new TeachingDocumentInput("文书", FULL_TEXT, START, END),
                new TeachingAnswer(List.of(
                        element("e1", START, BOUNDARIES.get(0), "GM", null)), List.of()));
        assertApiError(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED",
                () -> service.publish(missingSubType, TEACHER));

        HomeworkPublishRequest badRange = new HomeworkPublishRequest(
                "作业", "element", "G1",
                new TeachingDocumentInput("文书", FULL_TEXT, 10, 5),
                elementReferenceAnswer());
        assertApiError(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED",
                () -> service.publish(badRange, TEACHER));

        HomeworkPublishRequest danglingRelation = new HomeworkPublishRequest(
                "作业", "relation", "G1",
                new TeachingDocumentInput("文书", FULL_TEXT, START, END),
                new TeachingAnswer(referenceElements(), List.of(
                        relation("r1", "S", elementRef("e1"), elementRef("missing")))));
        assertApiError(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED",
                () -> service.publish(danglingRelation, TEACHER));

        HomeworkPublishRequest elementWithRelations = new HomeworkPublishRequest(
                "作业", "element", "G1",
                new TeachingDocumentInput("文书", FULL_TEXT, START, END),
                relationReferenceAnswer());
        assertApiError(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED",
                () -> service.publish(elementWithRelations, TEACHER));
        verify(homeworkRepository, never()).insert(any(Homework.class));
    }

    @Test
    @DisplayName("014 AC-05 非教师、学生、专家、管理员均不可发布；指南不存在返回 404")
    void rejectsPublishForNonTeachersAndMissingGuide() {
        for (CurrentUser user : List.of(STUDENT, EXPERT, PLAIN, ADMIN)) {
            assertApiError(HttpStatus.FORBIDDEN, "FORBIDDEN",
                    () -> service.publish(elementPublishRequest(), user));
        }
        when(guideService.getGuide("G1")).thenThrow(
                new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "指南不存在"));
        assertApiError(HttpStatus.NOT_FOUND, "NOT_FOUND",
                () -> service.publish(elementPublishRequest(), TEACHER));
        verifyNoInteractions(homeworkRepository, submissionRepository, submissionWriter);
    }

    // ---------- list ----------

    @Test
    @DisplayName("014 AC-01 教师列表：只返回本人作业并附提交人数")
    void listsTeacherHomeworksWithSubmittedCount() {
        Homework homework1 = homework("element");
        Homework homework2 = homework("relation");
        homework2.setId("H2");
        when(homeworkRepository.selectList(any())).thenReturn(List.of(homework1, homework2));
        when(submissionRepository.selectList(any())).thenReturn(List.of(
                submission("S1", "R1", "0.5000", LocalDateTime.now()),
                submission("S2", "R2", "1.0000", LocalDateTime.now())));

        List<HomeworkSummary> result = service.list(TEACHER);

        assertEquals(2, result.size());
        assertEquals(2, result.get(0).submittedCount());
        assertEquals(0, result.get(1).submittedCount());
        assertNull(result.get(0).submitted());
        assertNull(result.get(0).score());
        assertEquals("2027-01-02T10:00", result.get(0).createdAt());
    }

    @Test
    @DisplayName("015 AC-01 学生列表：只返回已发布作业与本人提交状态/得分")
    void listsStudentHomeworksWithOwnSubmissionState() {
        Homework elementHomework = homework("element");
        Homework relationHomework = homework("relation");
        relationHomework.setId("H2");
        when(homeworkRepository.selectList(any())).thenReturn(List.of(elementHomework, relationHomework));
        when(submissionRepository.selectList(any())).thenReturn(List.of(
                submission("S1", "R1", "0.5000", LocalDateTime.now())));

        List<HomeworkSummary> result = service.list(STUDENT);

        assertEquals(2, result.size());
        assertTrue(result.get(0).submitted());
        assertEquals(new BigDecimal("0.5000"), result.get(0).score());
        assertNull(result.get(0).submittedCount());
        assertTrue(!result.get(1).submitted());
        assertNull(result.get(1).score());
    }

    @Test
    @DisplayName("014/015 列表权限：普通用户、专家、管理员 403；同时具备教师/学生时按教师裁剪")
    void listsOnlyForTeachingRoles() {
        for (CurrentUser user : List.of(EXPERT, PLAIN, ADMIN)) {
            assertApiError(HttpStatus.FORBIDDEN, "FORBIDDEN", () -> service.list(user));
        }
        assertApiError(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", () -> service.list(null));
        verifyNoInteractions(homeworkRepository, submissionRepository);

        Homework homework = homework("element");
        when(homeworkRepository.selectList(any())).thenReturn(List.of(homework));
        when(submissionRepository.selectList(any())).thenReturn(List.of());
        List<HomeworkSummary> dual = service.list(DUAL);
        assertEquals(0, dual.get(0).submittedCount());
        assertNull(dual.get(0).submitted());
        List<HomeworkSummary> dual2 = service.list(BOTH_PERMISSIONS_BUT_STUDENT_FIRST);
        assertEquals(0, dual2.get(0).submittedCount());
        assertNull(dual2.get(0).submitted());
    }

    // ---------- detail ----------

    @Test
    @DisplayName("014 AC-06 教师查看本人作业详情含参考答案；访问他人作业 404")
    void teacherSeesReferenceOnlyForOwnHomework() {
        when(homeworkRepository.selectById("H1")).thenReturn(homework("element"));

        HomeworkDetail detail = service.getDetail("H1", TEACHER);

        assertNotNull(detail.referenceAnswer());
        assertEquals(2, detail.referenceAnswer().elements().size());
        assertNull(detail.submitted());
        assertNull(detail.elements());
        assertApiError(HttpStatus.NOT_FOUND, "NOT_FOUND",
                () -> service.getDetail("H1", TEACHER2));
    }

    @Test
    @DisplayName("015 AC-02/03/07 学生详情不含参考答案；关系作业返回固定要素集合；提交状态按本人")
    void studentSeesPublishedHomeworkWithoutReferenceAnswer() {
        when(homeworkRepository.selectById("H1")).thenReturn(homework("relation"));
        when(submissionRepository.selectOne(any())).thenReturn(null);

        HomeworkDetail before = service.getDetail("H1", STUDENT);

        assertNull(before.referenceAnswer());
        assertEquals(2, before.elements().size());
        assertEquals(false, before.submitted());
        assertEquals("published", before.status());

        when(submissionRepository.selectOne(any())).thenReturn(
                submission("S1", "R1", "0.5000", LocalDateTime.now()));
        HomeworkDetail after = service.getDetail("H1", STUDENT);
        assertNull(after.referenceAnswer());
        assertEquals(true, after.submitted());
    }

    @Test
    @DisplayName("014/015 详情权限与不存在：普通用户/专家/管理员 403，学生查不存在 404")
    void rejectsDetailForInvalidRoles() {
        when(homeworkRepository.selectById("H1")).thenReturn(homework("element"));
        for (CurrentUser user : List.of(EXPERT, PLAIN, ADMIN)) {
            assertApiError(HttpStatus.FORBIDDEN, "FORBIDDEN", () -> service.getDetail("H1", user));
        }
        when(homeworkRepository.selectById("missing")).thenReturn(null);
        assertApiError(HttpStatus.NOT_FOUND, "NOT_FOUND", () -> service.getDetail("missing", STUDENT));
    }

    // ---------- submit ----------

    @Test
    @DisplayName("015 AC-08/09 命题提交成功：判分 0.3333 并持久化首次作答与分数")
    void submitsElementHomeworkAndPersistsScore() {
        when(homeworkRepository.selectById("H1")).thenReturn(homework("element"));
        when(submissionRepository.selectOne(any())).thenReturn(null);
        ArgumentCaptor<Submission> captor = ArgumentCaptor.forClass(Submission.class);

        HomeworkResult result = service.submit(
                "H1", new HomeworkSubmissionRequest("REQ1", elementStudentAnswer()), STUDENT);

        verify(submissionWriter).insert(captor.capture());
        Submission saved = captor.getValue();
        assertEquals("S1", saved.getStudentId());
        assertEquals("H1", saved.getHomeworkId());
        assertEquals("REQ1", saved.getRequestId());
        assertEquals(new BigDecimal("0.3333"), saved.getScore());
        assertNotNull(saved.getSubmittedAt());
        assertEquals(new BigDecimal("0.3333"), result.score());
        assertEquals(2, result.referenceAnswer().elements().size());
        assertEquals(2, result.studentAnswer().elements().size());
        assertEquals("element", result.type());
        assertNotNull(result.submittedAt());
    }

    @Test
    @DisplayName("015 AC-04/05 非法作答/非空关系/关系越权要素/缺 requestId 均 422 且不写库")
    void rejectsInvalidSubmissions() {
        when(homeworkRepository.selectById("H1")).thenReturn(homework("element"));
        when(submissionRepository.selectOne(any())).thenReturn(null);

        TeachingAnswer outOfRange = new TeachingAnswer(List.of(
                element("s1", START + 1, BOUNDARIES.get(0), "GM", "GM-L")), List.of());
        assertApiError(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED",
                () -> service.submit("H1", new HomeworkSubmissionRequest("R1", outOfRange), STUDENT));
        TeachingAnswer withRelations = new TeachingAnswer(
                elementStudentAnswer().elements(), relationReferenceAnswer().relations());
        assertApiError(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED",
                () -> service.submit("H1", new HomeworkSubmissionRequest("R1", withRelations), STUDENT));
        assertApiError(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED",
                () -> service.submit("H1", new HomeworkSubmissionRequest("", elementStudentAnswer()), STUDENT));
        assertApiError(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED",
                () -> service.submit("H1", new HomeworkSubmissionRequest("R".repeat(129), elementStudentAnswer()), STUDENT));

        when(homeworkRepository.selectById("H2")).thenReturn(homework("relation"));
        TeachingAnswer changedElements = new TeachingAnswer(
                List.of(element("e1", START, BOUNDARIES.get(0), "GM", "GM-L")),
                List.of(relation("s1", "S", elementRef("e1"), elementRef("e2"))));
        assertApiError(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED",
                () -> service.submit("H2", new HomeworkSubmissionRequest("R2", changedElements), STUDENT));
        verify(submissionWriter, never()).insert(any(Submission.class));
    }

    @Test
    @DisplayName("015 AC-06 已提交后重复提交返回 409；相同 requestId 5 分钟内重放返回首次结果")
    void replaysSameRequestIdAndRejectsDifferentOne() {
        when(homeworkRepository.selectById("H1")).thenReturn(homework("element"));
        Submission existing = submission("S1", "REQ1", "0.5000", LocalDateTime.now());
        when(submissionRepository.selectOne(any())).thenReturn(existing);

        HomeworkResult replay = service.submit(
                "H1", new HomeworkSubmissionRequest("REQ1", elementStudentAnswer()), STUDENT);

        assertEquals(new BigDecimal("0.5000"), replay.score());
        verify(submissionWriter, never()).insert(any(Submission.class));
        assertApiError(HttpStatus.CONFLICT, "ALREADY_SUBMITTED",
                () -> service.submit("H1", new HomeworkSubmissionRequest("REQ2", elementStudentAnswer()), STUDENT));

        Submission expired = submission("S1", "REQ1", "0.5000", LocalDateTime.now().minusMinutes(6));
        when(submissionRepository.selectOne(any())).thenReturn(expired);
        assertApiError(HttpStatus.CONFLICT, "ALREADY_SUBMITTED",
                () -> service.submit("H1", new HomeworkSubmissionRequest("REQ1", elementStudentAnswer()), STUDENT));
    }

    @Test
    @DisplayName("015 AC-06 并发唯一键冲突：同 requestId 重放首次结果，不同 requestId 返回 409")
    void resolvesConcurrentDuplicateKey() {
        when(homeworkRepository.selectById("H1")).thenReturn(homework("element"));
        Submission winner = submission("S1", "REQ1", "0.5000", LocalDateTime.now());
        when(submissionRepository.selectOne(any())).thenReturn(null, winner);
        doThrow(new DuplicateKeyException("duplicate")).when(submissionWriter).insert(any(Submission.class));

        HomeworkResult result = service.submit(
                "H1", new HomeworkSubmissionRequest("REQ1", elementStudentAnswer()), STUDENT);

        assertEquals(new BigDecimal("0.5000"), result.score());

        when(submissionRepository.selectOne(any())).thenReturn(null, winner);
        assertApiError(HttpStatus.CONFLICT, "ALREADY_SUBMITTED",
                () -> service.submit("H1", new HomeworkSubmissionRequest("REQ2", elementStudentAnswer()), STUDENT));
    }

    @Test
    @DisplayName("015 AC-03/AC-09 关系提交使用固定要素集合，规范化后判分 1.0/0.0")
    void submitsRelationHomeworkWithFixedElements() {
        when(homeworkRepository.selectById("H1")).thenReturn(homework("relation"));
        when(submissionRepository.selectOne(any())).thenReturn(null);
        TeachingAnswer sameRelation = new TeachingAnswer(
                referenceElements(), List.of(relation("s1", "S", elementRef("e1"), elementRef("e2"))));
        ArgumentCaptor<Submission> captor = ArgumentCaptor.forClass(Submission.class);

        HomeworkResult result = service.submit(
                "H1", new HomeworkSubmissionRequest("REQ1", sameRelation), STUDENT);

        verify(submissionWriter).insert(captor.capture());
        assertEquals(new BigDecimal("1.0000"), captor.getValue().getScore());
        assertEquals(new BigDecimal("1.0000"), result.score());
        assertEquals(2, result.studentAnswer().elements().size());

        when(submissionRepository.selectOne(any())).thenReturn(null);
        TeachingAnswer reversed = new TeachingAnswer(
                List.of(), List.of(relation("s1", "S", elementRef("e2"), elementRef("e1"))));
        HomeworkResult reversedResult = service.submit(
                "H1", new HomeworkSubmissionRequest("REQ2", reversed), STUDENT);
        assertEquals(new BigDecimal("0.0000"), reversedResult.score());
        assertEquals(2, reversedResult.studentAnswer().elements().size());
    }

    @Test
    @DisplayName("015 提交/结果权限：教师、管理员、普通用户 403；作业不存在 404；未提交结果 409")
    void enforcesSubmitAndResultPermissions() {
        when(homeworkRepository.selectById("H1")).thenReturn(homework("element"));
        for (CurrentUser user : List.of(TEACHER, ADMIN, PLAIN, EXPERT)) {
            assertApiError(HttpStatus.FORBIDDEN, "FORBIDDEN",
                    () -> service.submit("H1", new HomeworkSubmissionRequest("R1", elementStudentAnswer()), user));
            assertApiError(HttpStatus.FORBIDDEN, "FORBIDDEN", () -> service.getResult("H1", user));
        }
        when(homeworkRepository.selectById("missing")).thenReturn(null);
        assertApiError(HttpStatus.NOT_FOUND, "NOT_FOUND",
                () -> service.submit("missing", new HomeworkSubmissionRequest("R1", elementStudentAnswer()), STUDENT));
        assertApiError(HttpStatus.NOT_FOUND, "NOT_FOUND", () -> service.getResult("missing", STUDENT));
        when(homeworkRepository.selectById("H1")).thenReturn(homework("element"));
        when(submissionRepository.selectOne(any())).thenReturn(null);
        assertApiError(HttpStatus.CONFLICT, "NOT_SUBMITTED", () -> service.getResult("H1", STUDENT));
    }

    @Test
    @DisplayName("015 AC-07/08 结果仅返回本人首次提交的答案与持久化分数")
    void returnsOwnResultOnly() {
        when(homeworkRepository.selectById("H1")).thenReturn(homework("element"));
        Submission existing = submission("S1", "REQ1", "0.5000", LocalDateTime.of(2027, 1, 2, 10, 5));
        when(submissionRepository.selectOne(any())).thenReturn(existing);

        HomeworkResult result = service.getResult("H1", STUDENT);

        assertEquals(new BigDecimal("0.5000"), result.score());
        assertEquals("2027-01-02T10:05", result.submittedAt());
        assertEquals(2, result.referenceAnswer().elements().size());
        assertEquals(2, result.studentAnswer().elements().size());

        when(submissionRepository.selectOne(any())).thenReturn(
                submission("S2", "REQ9", "0.0000", LocalDateTime.now()));
        HomeworkResult otherStudent = service.getResult("H1", STUDENT2);
        assertEquals(new BigDecimal("0.0000"), otherStudent.score());
    }

    // ---------- stats ----------

    @Test
    @DisplayName("016 AC-01/AC-03 统计：提交人数 2、个人 0.5/1.0 的平均为 0.7500，不含学生明细")
    void aggregatesStatsOnlyForOwnerTeacher() {
        when(homeworkRepository.selectById("H1")).thenReturn(homework("element"));
        when(submissionRepository.selectList(any())).thenReturn(List.of(
                submission("S1", "R1", "0.5000", LocalDateTime.now()),
                submission("S2", "R2", "1.0000", LocalDateTime.now())));

        HomeworkStats stats = service.getStats("H1", TEACHER);

        assertEquals("H1", stats.homeworkId());
        assertEquals("作业一", stats.title());
        assertEquals("element", stats.type());
        assertEquals(2, stats.submittedCount());
        assertEquals(new BigDecimal("0.7500"), stats.averageScore());
    }

    @Test
    @DisplayName("016 AC-02 无提交：人数 0、正确率为 null")
    void statsWithoutSubmissions() {
        when(homeworkRepository.selectById("H1")).thenReturn(homework("element"));
        when(submissionRepository.selectList(any())).thenReturn(List.of());
        HomeworkStats stats = service.getStats("H1", TEACHER);
        assertEquals(0, stats.submittedCount());
        assertNull(stats.averageScore());
    }

    @Test
    @DisplayName("016 AC-04 统计权限：非教师 403，其他教师/不存在 404")
    void enforcesStatsPermissions() {
        when(homeworkRepository.selectById("H1")).thenReturn(homework("element"));
        for (CurrentUser user : List.of(STUDENT, PLAIN, EXPERT, ADMIN)) {
            assertApiError(HttpStatus.FORBIDDEN, "FORBIDDEN", () -> service.getStats("H1", user));
        }
        assertApiError(HttpStatus.NOT_FOUND, "NOT_FOUND", () -> service.getStats("H1", TEACHER2));
        when(homeworkRepository.selectById("missing")).thenReturn(null);
        assertApiError(HttpStatus.NOT_FOUND, "NOT_FOUND", () -> service.getStats("missing", TEACHER));
    }
}

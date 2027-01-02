package com.legalarg.annotator.modules.teaching.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.f4b6a3.ulid.UlidCreator;
import com.legalarg.annotator.common.annotation.AnnotationRuleException;
import com.legalarg.annotator.common.annotation.PrecutBoundaryDeriver;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.guide.application.GuideService;
import com.legalarg.annotator.modules.guide.dto.GuideDetail;
import com.legalarg.annotator.modules.teaching.domain.TeachingAnswerValidator;
import com.legalarg.annotator.modules.teaching.domain.TeachingScorer;
import com.legalarg.annotator.modules.teaching.dto.HomeworkDetail;
import com.legalarg.annotator.modules.teaching.dto.HomeworkGuide;
import com.legalarg.annotator.modules.teaching.dto.HomeworkPublishRequest;
import com.legalarg.annotator.modules.teaching.dto.HomeworkResult;
import com.legalarg.annotator.modules.teaching.dto.HomeworkStats;
import com.legalarg.annotator.modules.teaching.dto.HomeworkSubmissionRequest;
import com.legalarg.annotator.modules.teaching.dto.HomeworkSummary;
import com.legalarg.annotator.modules.teaching.dto.TeachingAnswer;
import com.legalarg.annotator.modules.teaching.dto.TeachingDocument;
import com.legalarg.annotator.modules.teaching.dto.TeachingDocumentInput;
import com.legalarg.annotator.modules.teaching.dto.TeachingElement;
import com.legalarg.annotator.modules.teaching.entity.Homework;
import com.legalarg.annotator.modules.teaching.entity.Submission;
import com.legalarg.annotator.modules.teaching.repository.HomeworkRepository;
import com.legalarg.annotator.modules.teaching.repository.SubmissionRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 014–016 教学应用服务：作业发布/列表/详情、学生一次提交与判分、结果与聚合统计。
 *
 * <p>教学数据只读写 homework/submission 表，与正式任务、标注、裁定、导出隔离；
 * 指南通过 GuideService 应用服务读取并在发布时快照，不访问 guide Repository。</p>
 */
@Service
public class TeachingService {

    private static final String ACCOUNT_NORMAL = "normal";
    private static final String PERMISSION_TEACHER = "teacher";
    private static final String PERMISSION_STUDENT = "student";
    private static final String STATUS_PUBLISHED = "published";
    private static final String TYPE_ELEMENT = "element";
    private static final String TYPE_RELATION = "relation";
    private static final int MAX_TITLE_LENGTH = 200;
    private static final int MAX_DOCUMENT_NAME_LENGTH = 255;
    private static final int MAX_REQUEST_ID_LENGTH = 128;
    private static final int IDEMPOTENCY_MINUTES = 5;
    private static final TypeReference<List<Integer>> INTEGER_LIST = new TypeReference<>() {
    };
    private static final TypeReference<List<TeachingElement>> ELEMENT_LIST = new TypeReference<>() {
    };
    private static final TypeReference<List<String>> STRING_LIST = new TypeReference<>() {
    };

    private final HomeworkRepository homeworkRepository;
    private final SubmissionRepository submissionRepository;
    private final TeachingSubmissionWriter submissionWriter;
    private final GuideService guideService;
    private final ObjectMapper objectMapper;

    public TeachingService(
            HomeworkRepository homeworkRepository,
            SubmissionRepository submissionRepository,
            TeachingSubmissionWriter submissionWriter,
            GuideService guideService,
            ObjectMapper objectMapper) {
        this.homeworkRepository = homeworkRepository;
        this.submissionRepository = submissionRepository;
        this.submissionWriter = submissionWriter;
        this.guideService = guideService;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public List<HomeworkSummary> list(CurrentUser currentUser) {
        TeachingRole role = effectiveRole(currentUser);
        if (role == TeachingRole.TEACHER) {
            List<Homework> homeworks = homeworkRepository.selectList(
                    Wrappers.<Homework>lambdaQuery()
                            .eq(Homework::getTeacherId, currentUser.id())
                            .eq(Homework::getStatus, STATUS_PUBLISHED)
                            .orderByDesc(Homework::getCreatedAt)
                            .orderByDesc(Homework::getId));
            Map<String, Integer> counts = new HashMap<>();
            if (!homeworks.isEmpty()) {
                List<String> homeworkIds = homeworks.stream().map(Homework::getId).toList();
                List<Submission> submissions = submissionRepository.selectList(
                        Wrappers.<Submission>lambdaQuery().in(Submission::getHomeworkId, homeworkIds));
                for (Submission submission : submissions) {
                    counts.merge(submission.getHomeworkId(), 1, Integer::sum);
                }
            }
            return homeworks.stream()
                    .map(homework -> new HomeworkSummary(
                            homework.getId(),
                            homework.getTitle(),
                            homework.getType(),
                            homework.getStatus(),
                            textOf(homework.getCreatedAt()),
                            homework.getGuideName(),
                            homework.getGuideVersion(),
                            counts.getOrDefault(homework.getId(), 0),
                            null,
                            null))
                    .toList();
        }
        List<Homework> homeworks = homeworkRepository.selectList(
                Wrappers.<Homework>lambdaQuery()
                        .eq(Homework::getStatus, STATUS_PUBLISHED)
                        .orderByDesc(Homework::getCreatedAt)
                        .orderByDesc(Homework::getId));
        Map<String, Submission> ownSubmissions = new HashMap<>();
        List<Submission> submissions = submissionRepository.selectList(
                Wrappers.<Submission>lambdaQuery().eq(Submission::getStudentId, currentUser.id()));
        for (Submission submission : submissions) {
            ownSubmissions.put(submission.getHomeworkId(), submission);
        }
        return homeworks.stream()
                .map(homework -> {
                    Submission submission = ownSubmissions.get(homework.getId());
                    return new HomeworkSummary(
                            homework.getId(),
                            homework.getTitle(),
                            homework.getType(),
                            homework.getStatus(),
                            textOf(homework.getCreatedAt()),
                            homework.getGuideName(),
                            homework.getGuideVersion(),
                            null,
                            submission != null,
                            submission == null ? null : submission.getScore());
                })
                .toList();
    }

    @Transactional
    public HomeworkDetail publish(HomeworkPublishRequest request, CurrentUser currentUser) {
        requireTeacher(currentUser);
        if (request == null) {
            throw validation("请求不能为空");
        }
        String title = request.title() == null ? null : request.title().trim();
        if (title == null || title.isEmpty() || title.length() > MAX_TITLE_LENGTH) {
            throw validation("作业名称不能为空且不超过 200 个字符");
        }
        String type = request.type();
        if (!TYPE_ELEMENT.equals(type) && !TYPE_RELATION.equals(type)) {
            throw validation("作业类型只能为 element 或 relation");
        }
        if (isBlank(request.guideId())) {
            throw validation("请选择作业所用指南");
        }
        GuideDetail guide = guideService.getGuide(request.guideId());
        TeachingDocumentInput document = request.document();
        if (document == null) {
            throw validation("请提供文书与裁判理由范围");
        }
        String documentName = document.name() == null ? null : document.name().trim();
        if (documentName == null || documentName.isEmpty()
                || documentName.length() > MAX_DOCUMENT_NAME_LENGTH) {
            throw validation("文书名称不能为空且不超过 255 个字符");
        }
        if (document.fullText() == null || document.fullText().isBlank()) {
            throw validation("文书全文不能为空");
        }
        String fullText = document.fullText();
        Integer reasoningStart = document.reasoningStart();
        Integer reasoningEnd = document.reasoningEnd();
        if (reasoningStart == null || reasoningEnd == null
                || reasoningStart < 0 || reasoningEnd > fullText.length()
                || reasoningStart >= reasoningEnd) {
            throw validation("裁判理由范围不合法");
        }
        TeachingAnswer answer = request.answer();
        if (answer == null || answer.elements() == null || answer.relations() == null) {
            throw validation("参考答案结构不完整");
        }
        List<Integer> boundaries = PrecutBoundaryDeriver.deriveForRange(
                fullText, reasoningStart, reasoningEnd);
        try {
            TeachingAnswerValidator.validateElements(
                    answer.elements(), fullText, reasoningStart, reasoningEnd, boundaries, guide.tags());
        } catch (AnnotationRuleException exception) {
            throw validation("参考答案不合法：" + exception.getMessage());
        }
        if (TYPE_ELEMENT.equals(type)) {
            if (answer.elements().isEmpty()) {
                throw validation("命题作业的参考答案至少包含一个要素");
            }
            if (!answer.relations().isEmpty()) {
                throw validation("命题作业的参考答案不能包含关系");
            }
        } else {
            if (answer.elements().isEmpty()) {
                throw validation("关系作业必须指定非空的要素集合");
            }
            if (answer.relations().isEmpty()) {
                throw validation("关系作业的参考答案至少包含一条关系");
            }
            try {
                TeachingAnswerValidator.validateRelations(
                        answer.relations(), answer.elements(), guide.tags());
            } catch (AnnotationRuleException exception) {
                throw validation("参考答案不合法：" + exception.getMessage());
            }
        }
        Homework homework = new Homework();
        homework.setId(newId());
        homework.setTitle(title);
        homework.setType(type);
        homework.setStatus(STATUS_PUBLISHED);
        homework.setGuideId(guide.id());
        homework.setGuideName(guide.name());
        homework.setGuideVersion(guide.version());
        homework.setGuideTagsJson(writeJson(guide.tags()));
        homework.setTeacherId(currentUser.id());
        homework.setDocumentName(documentName);
        homework.setFullText(fullText);
        homework.setReasoningStart(reasoningStart);
        homework.setReasoningEnd(reasoningEnd);
        homework.setPrecutBoundariesJson(writeJson(boundaries));
        homework.setFixedElementsJson(TYPE_RELATION.equals(type) ? writeJson(answer.elements()) : null);
        homework.setReferenceAnswerJson(writeJson(answer));
        homework.setCreatedAt(LocalDateTime.now());
        homeworkRepository.insert(homework);
        return toDetail(homework, true, null);
    }

    @Transactional(readOnly = true)
    public HomeworkDetail getDetail(String homeworkId, CurrentUser currentUser) {
        TeachingRole role = effectiveRole(currentUser);
        Homework homework = findPublishedHomework(homeworkId);
        if (role == TeachingRole.TEACHER) {
            if (!currentUser.id().equals(homework.getTeacherId())) {
                throw notFound("作业不存在");
            }
            return toDetail(homework, true, null);
        }
        Submission submission = findSubmission(homeworkId, currentUser.id());
        return toDetail(homework, false, submission != null);
    }

    /**
     * 学生提交一次：先校验并判分，再以唯一键落库；相同 requestId 在 5 分钟内重放返回首次结果。
     * 本方法不包大事务，唯一键冲突（并发重复提交）时由独立写入事务回滚后重读首次成功结果。
     */
    public HomeworkResult submit(
            String homeworkId, HomeworkSubmissionRequest request, CurrentUser currentUser) {
        requireStudent(currentUser);
        if (request == null) {
            throw validation("请求不能为空");
        }
        String requestId = request.requestId();
        if (requestId == null || requestId.isBlank() || requestId.length() > MAX_REQUEST_ID_LENGTH) {
            throw validation("requestId 必须为 1 到 128 个字符");
        }
        Homework homework = findPublishedHomework(homeworkId);
        Submission existing = findSubmission(homeworkId, currentUser.id());
        if (existing != null) {
            return replayOrConflict(homework, existing, requestId);
        }
        TeachingAnswer submittedAnswer = normalizeSubmission(homework, request.answer());
        TeachingAnswer referenceAnswer = readAnswer(homework.getReferenceAnswerJson());
        BigDecimal score = TeachingScorer.score(homework.getType(), referenceAnswer, submittedAnswer);
        LocalDateTime now = LocalDateTime.now();
        Submission submission = new Submission();
        submission.setId(newId());
        submission.setHomeworkId(homeworkId);
        submission.setStudentId(currentUser.id());
        submission.setAnswerJson(writeJson(submittedAnswer));
        submission.setScore(score);
        submission.setRequestId(requestId);
        submission.setSubmittedAt(now);
        try {
            submissionWriter.insert(submission);
        } catch (DuplicateKeyException exception) {
            Submission first = findSubmission(homeworkId, currentUser.id());
            if (first == null) {
                throw conflict();
            }
            return replayOrConflict(homework, first, requestId);
        }
        return toResult(homework, submission);
    }

    @Transactional(readOnly = true)
    public HomeworkResult getResult(String homeworkId, CurrentUser currentUser) {
        requireStudent(currentUser);
        Homework homework = findPublishedHomework(homeworkId);
        Submission submission = findSubmission(homeworkId, currentUser.id());
        if (submission == null) {
            throw new ApiException(HttpStatus.CONFLICT, "NOT_SUBMITTED", "尚未提交该作业");
        }
        return toResult(homework, submission);
    }

    @Transactional(readOnly = true)
    public HomeworkStats getStats(String homeworkId, CurrentUser currentUser) {
        requireTeacher(currentUser);
        Homework homework = isBlank(homeworkId) ? null : homeworkRepository.selectById(homeworkId);
        if (homework == null || !STATUS_PUBLISHED.equals(homework.getStatus())
                || !currentUser.id().equals(homework.getTeacherId())) {
            throw notFound("作业不存在");
        }
        List<Submission> submissions = submissionRepository.selectList(
                Wrappers.<Submission>lambdaQuery().eq(Submission::getHomeworkId, homeworkId));
        BigDecimal averageScore = null;
        if (!submissions.isEmpty()) {
            BigDecimal sum = BigDecimal.ZERO;
            for (Submission submission : submissions) {
                if (submission.getScore() != null) {
                    sum = sum.add(submission.getScore());
                }
            }
            averageScore = sum.divide(
                    BigDecimal.valueOf(submissions.size()), TeachingScorer.SCALE, RoundingMode.HALF_UP);
        }
        return new HomeworkStats(
                homework.getId(), homework.getTitle(), homework.getType(),
                submissions.size(), averageScore);
    }

    /** 校验并规范化学生作答：命题只收要素；关系作业固定要素只读，只收关系。 */
    private TeachingAnswer normalizeSubmission(Homework homework, TeachingAnswer answer) {
        if (answer == null || answer.elements() == null || answer.relations() == null) {
            throw validation("作答结构不完整");
        }
        List<String> guideTags = readStringList(homework.getGuideTagsJson());
        List<Integer> boundaries = readBoundaries(homework.getPrecutBoundariesJson());
        int reasoningStart = homework.getReasoningStart();
        int reasoningEnd = homework.getReasoningEnd();
        if (TYPE_ELEMENT.equals(homework.getType())) {
            if (!answer.relations().isEmpty()) {
                throw validation("命题作业仅提交要素，不能包含关系");
            }
            try {
                TeachingAnswerValidator.validateElements(
                        answer.elements(), homework.getFullText(), reasoningStart, reasoningEnd,
                        boundaries, guideTags);
            } catch (AnnotationRuleException exception) {
                throw validation("作答不合法：" + exception.getMessage());
            }
            return new TeachingAnswer(new ArrayList<>(answer.elements()), List.of());
        }
        List<TeachingElement> fixedElements = readElements(homework.getFixedElementsJson());
        if (!answer.elements().isEmpty() && !sameElementSet(fixedElements, answer.elements())) {
            throw validation("关系作业的要素集合由教师指定，不能增删要素、修改标签或边界");
        }
        try {
            TeachingAnswerValidator.validateRelations(
                    answer.relations(), fixedElements, guideTags);
        } catch (AnnotationRuleException exception) {
            throw validation("作答不合法：" + exception.getMessage());
        }
        return new TeachingAnswer(fixedElements, new ArrayList<>(answer.relations()));
    }

    private HomeworkResult replayOrConflict(
            Homework homework, Submission existing, String requestId) {
        if (requestId.equals(existing.getRequestId()) && withinIdempotencyWindow(existing)) {
            return toResult(homework, existing);
        }
        throw conflict();
    }

    private boolean withinIdempotencyWindow(Submission submission) {
        LocalDateTime submittedAt = submission.getSubmittedAt();
        if (submittedAt == null) {
            return false;
        }
        return !LocalDateTime.now().isAfter(submittedAt.plusMinutes(IDEMPOTENCY_MINUTES));
    }

    private boolean sameElementSet(
            List<TeachingElement> fixedElements, List<TeachingElement> submittedElements) {
        if (fixedElements.size() != submittedElements.size()) {
            return false;
        }
        Set<String> fixedSignatures = new HashSet<>();
        for (TeachingElement element : fixedElements) {
            fixedSignatures.add(elementSignature(element));
        }
        Set<String> submittedSignatures = new HashSet<>();
        for (TeachingElement element : submittedElements) {
            submittedSignatures.add(elementSignature(element));
        }
        return fixedSignatures.equals(submittedSignatures);
    }

    private String elementSignature(TeachingElement element) {
        if (element == null) {
            return "null";
        }
        return element.key() + "|" + element.start() + "|" + element.end() + "|"
                + element.primaryTag() + "|" + (element.subType() == null ? "" : element.subType());
    }

    private HomeworkDetail toDetail(Homework homework, boolean teacherView, Boolean submitted) {
        TeachingDocument document = new TeachingDocument(
                homework.getDocumentName(),
                homework.getFullText(),
                homework.getReasoningStart(),
                homework.getReasoningEnd(),
                readBoundaries(homework.getPrecutBoundariesJson()));
        HomeworkGuide guide = new HomeworkGuide(
                homework.getGuideId(), homework.getGuideName(), homework.getGuideVersion());
        List<TeachingElement> elements = TYPE_RELATION.equals(homework.getType())
                ? readElements(homework.getFixedElementsJson())
                : null;
        TeachingAnswer referenceAnswer = teacherView
                ? readAnswer(homework.getReferenceAnswerJson())
                : null;
        Boolean submittedFlag = teacherView ? null : Boolean.TRUE.equals(submitted);
        return new HomeworkDetail(
                homework.getId(),
                homework.getTitle(),
                homework.getType(),
                homework.getStatus(),
                textOf(homework.getCreatedAt()),
                guide,
                document,
                elements,
                referenceAnswer,
                submittedFlag);
    }

    private HomeworkResult toResult(Homework homework, Submission submission) {
        return new HomeworkResult(
                homework.getId(),
                homework.getType(),
                submission.getScore(),
                textOf(submission.getSubmittedAt()),
                readAnswer(homework.getReferenceAnswerJson()),
                readAnswer(submission.getAnswerJson()));
    }

    private Homework findPublishedHomework(String homeworkId) {
        Homework homework = isBlank(homeworkId) ? null : homeworkRepository.selectById(homeworkId);
        if (homework == null || !STATUS_PUBLISHED.equals(homework.getStatus())) {
            throw notFound("作业不存在");
        }
        return homework;
    }

    private Submission findSubmission(String homeworkId, String studentId) {
        return submissionRepository.selectOne(Wrappers.<Submission>lambdaQuery()
                .eq(Submission::getHomeworkId, homeworkId)
                .eq(Submission::getStudentId, studentId));
    }

    private TeachingRole effectiveRole(CurrentUser currentUser) {
        requireNormalUser(currentUser);
        if (hasPermission(currentUser, PERMISSION_TEACHER)) {
            return TeachingRole.TEACHER;
        }
        if (hasPermission(currentUser, PERMISSION_STUDENT)) {
            return TeachingRole.STUDENT;
        }
        throw forbidden();
    }

    private void requireTeacher(CurrentUser currentUser) {
        requireNormalUser(currentUser);
        if (!hasPermission(currentUser, PERMISSION_TEACHER)) {
            throw forbidden();
        }
    }

    private void requireStudent(CurrentUser currentUser) {
        requireNormalUser(currentUser);
        if (!hasPermission(currentUser, PERMISSION_STUDENT)) {
            throw forbidden();
        }
    }

    private void requireNormalUser(CurrentUser currentUser) {
        if (currentUser == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "请先登录");
        }
        if (!ACCOUNT_NORMAL.equals(currentUser.accountType())) {
            throw forbidden();
        }
    }

    private boolean hasPermission(CurrentUser currentUser, String permission) {
        return currentUser.permissions() != null && currentUser.permissions().contains(permission);
    }

    private List<Integer> readBoundaries(String json) {
        if (isBlank(json)) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, INTEGER_LIST);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("预切边界无法解析", exception);
        }
    }

    private List<TeachingElement> readElements(String json) {
        if (isBlank(json)) {
            return new ArrayList<>();
        }
        try {
            List<TeachingElement> elements = objectMapper.readValue(json, ELEMENT_LIST);
            return elements == null ? new ArrayList<>() : new ArrayList<>(elements);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("要素集合无法解析", exception);
        }
    }

    private List<String> readStringList(String json) {
        if (isBlank(json)) {
            return List.of();
        }
        try {
            List<String> values = objectMapper.readValue(json, STRING_LIST);
            return values == null ? List.of() : values;
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("指南标签无法解析", exception);
        }
    }

    private TeachingAnswer readAnswer(String json) {
        if (isBlank(json)) {
            throw new IllegalStateException("作答内容为空");
        }
        try {
            return objectMapper.readValue(json, TeachingAnswer.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("作答内容无法解析", exception);
        }
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("内容无法序列化", exception);
        }
    }

    private static String textOf(LocalDateTime value) {
        return value == null ? null : value.toString();
    }

    private static boolean isBlank(String value) {
        return value == null || value.trim().isEmpty();
    }

    private static String newId() {
        return UlidCreator.getUlid().toString().toUpperCase();
    }

    private static ApiException validation(String message) {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", message);
    }

    private static ApiException notFound(String message) {
        return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", message);
    }

    private static ApiException conflict() {
        return new ApiException(
                HttpStatus.CONFLICT, "ALREADY_SUBMITTED", "该作业已提交，不能再次提交或修改");
    }

    private static ApiException forbidden() {
        return new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "当前身份无权访问该教学资源");
    }

    private enum TeachingRole {
        TEACHER,
        STUDENT
    }
}

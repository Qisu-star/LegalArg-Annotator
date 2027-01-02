package com.legalarg.annotator.modules.teaching.controller;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.api.GlobalExceptionHandler;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.teaching.application.TeachingService;
import com.legalarg.annotator.modules.teaching.dto.HomeworkDetail;
import com.legalarg.annotator.modules.teaching.dto.HomeworkGuide;
import com.legalarg.annotator.modules.teaching.dto.HomeworkPublishRequest;
import com.legalarg.annotator.modules.teaching.dto.HomeworkResult;
import com.legalarg.annotator.modules.teaching.dto.HomeworkStats;
import com.legalarg.annotator.modules.teaching.dto.HomeworkSubmissionRequest;
import com.legalarg.annotator.modules.teaching.dto.HomeworkSummary;
import com.legalarg.annotator.modules.teaching.dto.TeachingAnswer;
import com.legalarg.annotator.modules.teaching.dto.TeachingDocument;
import com.legalarg.annotator.modules.teaching.dto.TeachingElement;
import com.legalarg.annotator.modules.teaching.dto.TeachingRelation;
import com.legalarg.annotator.modules.teaching.dto.TeachingRelationOperand;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class TeachingControllerTest {

    private static final CurrentUser STUDENT =
            new CurrentUser("S1", "student01", "normal", List.of("student"));
    private static final String ANSWER_JSON =
            "{\"elements\":[{\"key\":\"s1\",\"start\":0,\"end\":4,\"primaryTag\":\"GM\",\"subType\":\"GM-L\"}],"
                    + "\"relations\":[]}";

    private final TeachingService teachingService = mock(TeachingService.class);
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new TeachingController(teachingService))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
        SecurityContextHolder.getContext()
                .setAuthentication(new UsernamePasswordAuthenticationToken(STUDENT, null, List.of()));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private static TeachingElement element(String key, int start, int end, String primary, String subType) {
        return new TeachingElement(key, start, end, primary, subType);
    }

    private static TeachingAnswer referenceAnswer() {
        return new TeachingAnswer(
                List.of(element("e1", 0, 4, "GM", "GM-L"), element("e2", 4, 8, "SM", "SM")),
                List.of());
    }

    private static HomeworkDetail detail() {
        return new HomeworkDetail(
                "01JFH3Z9QK8M2T5V7W0X1Y2Z3B",
                "违约责任要素练习",
                "element",
                "published",
                "2027-01-02T10:00",
                new HomeworkGuide("G1", "法律论证结构标注指南", "v1.2"),
                new TeachingDocument("合成文书", "前文。裁判理由第一句。第二句；第三句。结语", 3, 20,
                        List.of(12, 16)),
                null,
                referenceAnswer(),
                null);
    }

    @Test
    @DisplayName("014 AC-01 作业列表接口：教师字段存在、学生字段缺省")
    void listsHomework() throws Exception {
        when(teachingService.list(any())).thenReturn(List.of(
                new HomeworkSummary(
                        "01JFH3Z9QK8M2T5V7W0X1Y2Z3B", "违约责任要素练习", "element", "published",
                        "2027-01-02T10:00", "法律论证结构标注指南", "v1.2", 2, null, null)));

        mockMvc.perform(get("/homework"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].title").value("违约责任要素练习"))
                .andExpect(jsonPath("$[0].type").value("element"))
                .andExpect(jsonPath("$[0].submittedCount").value(2))
                .andExpect(jsonPath("$[0].submitted").doesNotExist())
                .andExpect(jsonPath("$[0].score").doesNotExist());
    }

    @Test
    @DisplayName("015 AC-01 学生列表：未提交时 submitted=false 且 score=null，教师字段缺省")
    void listsHomeworkForStudent() throws Exception {
        when(teachingService.list(any())).thenReturn(List.of(
                new HomeworkSummary(
                        "01JFH3Z9QK8M2T5V7W0X1Y2Z3B", "违约责任要素练习", "element", "published",
                        "2027-01-02T10:00", "法律论证结构标注指南", "v1.2", null, false, null)));

        mockMvc.perform(get("/homework"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].submitted").value(false))
                .andExpect(jsonPath("$[0].score").value(nullValue()))
                .andExpect(jsonPath("$[0].submittedCount").doesNotExist());
    }

    @Test
    @DisplayName("014 AC-02 发布接口返回 201 与含参考答案的详情，并绑定请求体")
    void publishesHomework() throws Exception {
        when(teachingService.publish(any(), any())).thenReturn(detail());
        String body = """
                {
                  "title": "违约责任要素练习",
                  "type": "element",
                  "guideId": "G1",
                  "document": {"name": "合成文书", "fullText": "前文。裁判理由第一句。第二句；第三句。结语",
                    "reasoningStart": 3, "reasoningEnd": 20},
                  "answer": {"elements": [
                    {"key": "e1", "start": 3, "end": 12, "primaryTag": "GM", "subType": "GM-L"}
                  ], "relations": []}
                }
                """;

        mockMvc.perform(post("/homework")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value("01JFH3Z9QK8M2T5V7W0X1Y2Z3B"))
                .andExpect(jsonPath("$.status").value("published"))
                .andExpect(jsonPath("$.referenceAnswer.elements", hasSize(2)))
                .andExpect(jsonPath("$.document.precutBoundaries[0]").value(12))
                .andExpect(jsonPath("$.submitted").doesNotExist());

        ArgumentCaptor<HomeworkPublishRequest> captor = ArgumentCaptor.forClass(HomeworkPublishRequest.class);
        verify(teachingService).publish(captor.capture(), eq(STUDENT));
        assertEquals("违约责任要素练习", captor.getValue().title());
        assertEquals("element", captor.getValue().type());
        assertEquals("G1", captor.getValue().guideId());
        assertEquals(3, captor.getValue().document().reasoningStart());
        assertEquals(1, captor.getValue().answer().elements().size());
    }

    @Test
    @DisplayName("014/015 详情接口与 404/403 错误映射")
    void getsHomeworkDetail() throws Exception {
        when(teachingService.getDetail(eq("H1"), any())).thenReturn(detail());
        when(teachingService.getDetail(eq("missing"), any()))
                .thenThrow(new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "作业不存在"));
        when(teachingService.getDetail(eq("forbidden"), any()))
                .thenThrow(new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "当前身份无权访问该教学资源"));

        mockMvc.perform(get("/homework/H1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.referenceAnswer.elements", hasSize(2)))
                .andExpect(jsonPath("$.document.precutBoundaries[1]").value(16));
        mockMvc.perform(get("/homework/missing"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        mockMvc.perform(get("/homework/forbidden"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    @DisplayName("015 AC-06 提交接口：绑定 requestId/answer，返回 200；重复 409、校验 422 映射")
    void submitsHomework() throws Exception {
        when(teachingService.submit(eq("H1"), any(), any())).thenReturn(
                new HomeworkResult(
                        "H1", "element", new BigDecimal("0.3333"), "2027-01-02T10:05",
                        referenceAnswer(),
                        new TeachingAnswer(List.of(element("s1", 0, 4, "GM", "GM-L")), List.of())));
        when(teachingService.submit(eq("dup"), any(), any()))
                .thenThrow(new ApiException(HttpStatus.CONFLICT, "ALREADY_SUBMITTED", "该作业已提交"));
        when(teachingService.submit(eq("bad"), any(), any()))
                .thenThrow(new ApiException(
                        HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "作答不合法"));
        String body = "{\"requestId\":\"REQ1\",\"answer\":" + ANSWER_JSON + "}";

        mockMvc.perform(post("/homework/H1/submissions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(0.3333))
                .andExpect(jsonPath("$.referenceAnswer.elements", hasSize(2)))
                .andExpect(jsonPath("$.studentAnswer.elements", hasSize(1)));

        ArgumentCaptor<HomeworkSubmissionRequest> captor =
                ArgumentCaptor.forClass(HomeworkSubmissionRequest.class);
        verify(teachingService).submit(eq("H1"), captor.capture(), eq(STUDENT));
        assertEquals("REQ1", captor.getValue().requestId());
        assertEquals("s1", captor.getValue().answer().elements().get(0).key());

        mockMvc.perform(post("/homework/dup/submissions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ALREADY_SUBMITTED"));
        mockMvc.perform(post("/homework/bad/submissions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    @DisplayName("015 结果接口返回参考答案/作答/分数；未提交 409 NOT_SUBMITTED")
    void getsHomeworkResult() throws Exception {
        when(teachingService.getResult(eq("H1"), any())).thenReturn(
                new HomeworkResult(
                        "H1", "element", new BigDecimal("0.3333"), "2027-01-02T10:05",
                        referenceAnswer(),
                        new TeachingAnswer(List.of(element("s1", 0, 4, "GM", "GM-L")), List.of())));
        when(teachingService.getResult(eq("none"), any()))
                .thenThrow(new ApiException(HttpStatus.CONFLICT, "NOT_SUBMITTED", "尚未提交该作业"));

        mockMvc.perform(get("/homework/H1/result"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(0.3333))
                .andExpect(jsonPath("$.referenceAnswer.elements", hasSize(2)))
                .andExpect(jsonPath("$.studentAnswer.elements", hasSize(1)));
        mockMvc.perform(get("/homework/none/result"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("NOT_SUBMITTED"));
    }

    @Test
    @DisplayName("016 统计接口：聚合字段、无提交 null 与 404/403 映射")
    void getsHomeworkStats() throws Exception {
        when(teachingService.getStats(eq("H1"), any())).thenReturn(
                new HomeworkStats("H1", "违约责任要素练习", "element", 2, new BigDecimal("0.7500")));
        when(teachingService.getStats(eq("none"), any())).thenReturn(
                new HomeworkStats("none", "空作业", "relation", 0, null));
        when(teachingService.getStats(eq("missing"), any()))
                .thenThrow(new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "作业不存在"));
        when(teachingService.getStats(eq("forbidden"), any()))
                .thenThrow(new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "当前身份无权访问该教学资源"));

        mockMvc.perform(get("/homework/H1/stats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.homeworkId").value("H1"))
                .andExpect(jsonPath("$.title").value("违约责任要素练习"))
                .andExpect(jsonPath("$.type").value("element"))
                .andExpect(jsonPath("$.submittedCount").value(2))
                .andExpect(jsonPath("$.averageScore").value(0.75));
        mockMvc.perform(get("/homework/none/stats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.submittedCount").value(0))
                .andExpect(jsonPath("$.averageScore").doesNotExist());
        mockMvc.perform(get("/homework/missing/stats"))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/homework/forbidden/stats"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("014 非法 JSON 返回 422，未支持的方法返回 405")
    void mapsMalformedBodyAndUnsupportedMethod() throws Exception {
        mockMvc.perform(post("/homework")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        mockMvc.perform(delete("/homework/H1"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"));
    }
}

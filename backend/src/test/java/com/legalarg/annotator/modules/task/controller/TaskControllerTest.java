package com.legalarg.annotator.modules.task.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.api.GlobalExceptionHandler;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.task.application.TaskService;
import com.legalarg.annotator.modules.task.dto.CreateTaskResponse;
import com.legalarg.annotator.modules.task.dto.CreatedDocumentStage;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class TaskControllerTest {

    private static final CurrentUser USER =
            new CurrentUser("U00000000000000000000000001", "user01", "normal", List.of());

    private final TaskService taskService = mock(TaskService.class);
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new TaskController(taskService))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
        SecurityContextHolder.getContext()
                .setAuthentication(new UsernamePasswordAuthenticationToken(USER, null, List.of()));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("AC-04 创建任务成功返回 201")
    void createTaskReturns201() throws Exception {
        when(taskService.create(any(), any())).thenReturn(new CreateTaskResponse(
                "TASK1", "任务", "in_progress",
                List.of(new CreatedDocumentStage("DOC1", "文书", "cutting", "annotating")),
                List.of()));
        String body = """
                {"name":"任务","guideId":"G1","documents":[
                  {"name":"文书","fullText":"本院认为，被告违约。","reasoningStart":0,"reasoningEnd":10}
                ],"annotatorIds":["U1","U2"],"adjudicatorId":"U3","expertId":null}
                """;

        mockMvc.perform(post("/tasks").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value("TASK1"))
                .andExpect(jsonPath("$.status").value("in_progress"))
                .andExpect(jsonPath("$.documents[0].stageStatus").value("annotating"));
    }

    @Test
    @DisplayName("AC-05 创建校验失败返回 422")
    void createTaskValidationError() throws Exception {
        when(taskService.create(any(), any()))
                .thenThrow(new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "至少需要两名不同的标注员"));
        String body = """
                {"name":"任务","guideId":"G1","documents":[
                  {"name":"文书","fullText":"本院认为，被告违约。","reasoningStart":0,"reasoningEnd":10}
                ],"annotatorIds":["U1"],"adjudicatorId":"U3"}
                """;

        mockMvc.perform(post("/tasks").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }
}

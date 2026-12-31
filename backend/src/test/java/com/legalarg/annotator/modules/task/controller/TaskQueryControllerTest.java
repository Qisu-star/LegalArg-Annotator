package com.legalarg.annotator.modules.task.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.legalarg.annotator.common.api.GlobalExceptionHandler;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.task.application.TaskQueryService;
import com.legalarg.annotator.modules.task.dto.ManagedTaskItem;
import com.legalarg.annotator.modules.task.dto.ManagedTaskPage;
import com.legalarg.annotator.modules.task.dto.MyTaskAction;
import com.legalarg.annotator.modules.task.dto.MyTaskItem;
import com.legalarg.annotator.modules.task.dto.MyTaskPage;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class TaskQueryControllerTest {

    private static final CurrentUser USER =
            new CurrentUser("U1", "user01", "normal", List.of());

    private final TaskQueryService taskQueryService = mock(TaskQueryService.class);
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new TaskQueryController(taskQueryService))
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
    @DisplayName("AC-01/AC-05 我的任务接口返回分页和入口")
    void listMyTasks() throws Exception {
        when(taskQueryService.listMyTasks(any(), anyInt(), anyInt(), any())).thenReturn(
                new MyTaskPage(
                        List.of(new MyTaskItem(
                                "T1", "任务", "创建者", "参与人", List.of("标注员"), "in_progress",
                                "切割标注 · 标注中", "2026-12-31T12:00", List.of(
                                        new MyTaskAction("annotate", "进入切割标注", true, null, "cutting", "D1")))),
                        1, 1, 20));

        mockMvc.perform(get("/tasks/mine").param("q", "任务").param("page", "1").param("pageSize", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].name").value("任务"))
                .andExpect(jsonPath("$.items[0].actions[0].enabled").value(true))
                .andExpect(jsonPath("$.items[0].actions[0].stage").value("cutting"))
                .andExpect(jsonPath("$.items[0].actions[0].docId").value("D1"))
                .andExpect(jsonPath("$.items[0].documents").doesNotExist());
    }

    @Test
    @DisplayName("AC-03 管理员任务管理接口只返回元数据")
    void listManagedTasks() throws Exception {
        when(taskQueryService.listManagedTasks(any(), anyInt(), anyInt(), any())).thenReturn(
                new ManagedTaskPage(
                        List.of(new ManagedTaskItem(
                                "T2", "任务", "创建者", List.of("标注员"), "裁定者", null,
                                "completed", "2026-12-31T12:00", List.of())),
                        1, 1, 20));

        mockMvc.perform(get("/tasks"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].creator").value("创建者"))
                .andExpect(jsonPath("$.items[0].annotators[0]").value("标注员"))
                .andExpect(jsonPath("$.items[0].documents").doesNotExist())
                .andExpect(jsonPath("$.items[0].content").doesNotExist());
    }
}

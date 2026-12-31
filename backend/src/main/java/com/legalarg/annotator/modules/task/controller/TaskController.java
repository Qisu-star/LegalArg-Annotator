package com.legalarg.annotator.modules.task.controller;

import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.task.application.TaskService;
import com.legalarg.annotator.modules.task.dto.CreateTaskRequest;
import com.legalarg.annotator.modules.task.dto.CreateTaskResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 004 创建标注任务接口。
 */
@RestController
@RequestMapping("/tasks")
public class TaskController {

    private final TaskService taskService;

    public TaskController(TaskService taskService) {
        this.taskService = taskService;
    }

    @PostMapping
    public ResponseEntity<CreateTaskResponse> createTask(
            @RequestBody CreateTaskRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED).body(taskService.create(request, currentUser));
    }
}

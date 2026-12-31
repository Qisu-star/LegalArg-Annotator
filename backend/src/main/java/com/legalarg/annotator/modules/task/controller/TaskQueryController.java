package com.legalarg.annotator.modules.task.controller;

import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.task.application.TaskQueryService;
import com.legalarg.annotator.modules.task.dto.ManagedTaskPage;
import com.legalarg.annotator.modules.task.dto.MyTaskPage;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 005 我的任务与管理员任务管理查询接口。
 */
@RestController
@RequestMapping("/tasks")
public class TaskQueryController {

    private final TaskQueryService taskQueryService;

    public TaskQueryController(TaskQueryService taskQueryService) {
        this.taskQueryService = taskQueryService;
    }

    @GetMapping("/mine")
    public MyTaskPage listMyTasks(
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return taskQueryService.listMyTasks(q, page, pageSize, currentUser);
    }

    @GetMapping
    public ManagedTaskPage listManagedTasks(
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return taskQueryService.listManagedTasks(q, page, pageSize, currentUser);
    }
}

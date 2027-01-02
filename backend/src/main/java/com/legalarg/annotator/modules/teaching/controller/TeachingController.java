package com.legalarg.annotator.modules.teaching.controller;

import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.teaching.application.TeachingService;
import com.legalarg.annotator.modules.teaching.dto.HomeworkDetail;
import com.legalarg.annotator.modules.teaching.dto.HomeworkPublishRequest;
import com.legalarg.annotator.modules.teaching.dto.HomeworkResult;
import com.legalarg.annotator.modules.teaching.dto.HomeworkStats;
import com.legalarg.annotator.modules.teaching.dto.HomeworkSubmissionRequest;
import com.legalarg.annotator.modules.teaching.dto.HomeworkSummary;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 014–016 教学接口：作业发布/列表/详情、学生一次提交与结果、教师聚合统计。
 */
@RestController
@RequestMapping("/homework")
public class TeachingController {

    private final TeachingService teachingService;

    public TeachingController(TeachingService teachingService) {
        this.teachingService = teachingService;
    }

    @GetMapping
    public List<HomeworkSummary> listHomework(@AuthenticationPrincipal CurrentUser currentUser) {
        return teachingService.list(currentUser);
    }

    @PostMapping
    public ResponseEntity<HomeworkDetail> publishHomework(
            @RequestBody HomeworkPublishRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(teachingService.publish(request, currentUser));
    }

    @GetMapping("/{id}")
    public HomeworkDetail getHomework(
            @PathVariable String id,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return teachingService.getDetail(id, currentUser);
    }

    @PostMapping("/{id}/submissions")
    public HomeworkResult submitHomework(
            @PathVariable String id,
            @RequestBody HomeworkSubmissionRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return teachingService.submit(id, request, currentUser);
    }

    @GetMapping("/{id}/result")
    public HomeworkResult getHomeworkResult(
            @PathVariable String id,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return teachingService.getResult(id, currentUser);
    }

    @GetMapping("/{id}/stats")
    public HomeworkStats getHomeworkStats(
            @PathVariable String id,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return teachingService.getStats(id, currentUser);
    }
}

package com.legalarg.annotator.modules.annotation.controller;

import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.annotation.application.AnnotationService;
import com.legalarg.annotator.modules.annotation.dto.AnnotationDraftView;
import com.legalarg.annotator.modules.annotation.dto.AnnotationMineResponse;
import com.legalarg.annotator.modules.annotation.dto.AnnotationSubmitResponse;
import com.legalarg.annotator.modules.annotation.dto.CuttingDraftRequest;
import com.legalarg.annotator.modules.annotation.dto.CuttingSubmitRequest;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 006/007 三阶段通用标注草稿与提交接口；阶段 1 仅实现 cutting 处理。
 */
@RestController
@RequestMapping("/annotations")
public class AnnotationController {

    private final AnnotationService annotationService;

    public AnnotationController(AnnotationService annotationService) {
        this.annotationService = annotationService;
    }

    @GetMapping("/{taskId}/{docId}/{stage}/mine")
    public AnnotationMineResponse getMyState(
            @PathVariable String taskId,
            @PathVariable String docId,
            @PathVariable String stage,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return annotationService.getMyState(taskId, docId, stage, currentUser);
    }

    @PutMapping("/{taskId}/{docId}/{stage}/draft")
    public AnnotationDraftView saveDraft(
            @PathVariable String taskId,
            @PathVariable String docId,
            @PathVariable String stage,
            @RequestBody CuttingDraftRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return annotationService.saveDraft(taskId, docId, stage, request, currentUser);
    }

    @PostMapping("/{taskId}/{docId}/{stage}/submit")
    public AnnotationSubmitResponse submit(
            @PathVariable String taskId,
            @PathVariable String docId,
            @PathVariable String stage,
            @RequestBody CuttingSubmitRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return annotationService.submit(taskId, docId, stage, request, currentUser);
    }
}

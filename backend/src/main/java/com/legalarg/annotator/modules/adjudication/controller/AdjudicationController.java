package com.legalarg.annotator.modules.adjudication.controller;

import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.adjudication.application.AdjudicationService;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationActionResponse;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationCommentsResponse;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationConfirmRequest;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationConfirmResponse;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationDetailView;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationDraftRequest;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationPendingView;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationRejectRequest;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationStartRequest;
import com.legalarg.annotator.modules.adjudication.dto.AdjudicationTransferRequest;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 010/011 裁定工作台与批注接口。
 */
@RestController
@RequestMapping("/adjudications")
public class AdjudicationController {

    private final AdjudicationService adjudicationService;

    public AdjudicationController(AdjudicationService adjudicationService) {
        this.adjudicationService = adjudicationService;
    }

    @GetMapping("/pending")
    public AdjudicationPendingView pending(
            @RequestParam String taskId,
            @RequestParam String docId,
            @RequestParam String stage,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return adjudicationService.pending(taskId, docId, stage, currentUser);
    }

    @PostMapping("/start")
    public AdjudicationDetailView start(
            @RequestBody AdjudicationStartRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return adjudicationService.start(request, currentUser);
    }

    @GetMapping("/{adjudicationId}")
    public AdjudicationDetailView get(
            @PathVariable String adjudicationId,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return adjudicationService.get(adjudicationId, currentUser);
    }

    @PutMapping("/{adjudicationId}/draft")
    public AdjudicationDetailView saveDraft(
            @PathVariable String adjudicationId,
            @RequestBody AdjudicationDraftRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return adjudicationService.saveDraft(adjudicationId, request, currentUser);
    }

    @PostMapping("/{adjudicationId}/confirm")
    public AdjudicationConfirmResponse confirm(
            @PathVariable String adjudicationId,
            @RequestBody AdjudicationConfirmRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return adjudicationService.confirm(adjudicationId, request, currentUser);
    }

    @PostMapping("/{adjudicationId}/reject")
    public AdjudicationActionResponse reject(
            @PathVariable String adjudicationId,
            @RequestBody(required = false) AdjudicationRejectRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return adjudicationService.reject(adjudicationId, request, currentUser);
    }

    @PostMapping("/{adjudicationId}/cancel")
    public AdjudicationActionResponse cancel(
            @PathVariable String adjudicationId,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return adjudicationService.cancel(adjudicationId, currentUser);
    }

    @PostMapping("/{adjudicationId}/transfer")
    public AdjudicationActionResponse transfer(
            @PathVariable String adjudicationId,
            @RequestBody AdjudicationTransferRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return adjudicationService.transfer(adjudicationId, request, currentUser);
    }

    @GetMapping("/{adjudicationId}/comments")
    public AdjudicationCommentsResponse comments(
            @PathVariable String adjudicationId,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return adjudicationService.comments(adjudicationId, currentUser);
    }
}

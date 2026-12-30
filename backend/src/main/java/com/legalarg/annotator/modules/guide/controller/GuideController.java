package com.legalarg.annotator.modules.guide.controller;

import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.guide.application.GuideService;
import com.legalarg.annotator.modules.guide.dto.ExtractGuideRequest;
import com.legalarg.annotator.modules.guide.dto.ExtractGuideResponse;
import com.legalarg.annotator.modules.guide.dto.GuideDetail;
import com.legalarg.annotator.modules.guide.dto.GuideSummary;
import com.legalarg.annotator.modules.guide.dto.PublishGuideRequest;
import jakarta.validation.Valid;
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

@RestController
@RequestMapping("/guides")
public class GuideController {

    private final GuideService guideService;

    public GuideController(GuideService guideService) {
        this.guideService = guideService;
    }

    @PostMapping("/extract")
    public ExtractGuideResponse extract(
            @Valid @RequestBody ExtractGuideRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return guideService.extract(request.content(), currentUser);
    }

    @PostMapping
    public ResponseEntity<GuideDetail> publish(
            @Valid @RequestBody PublishGuideRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED).body(guideService.publish(request, currentUser));
    }

    @GetMapping
    public List<GuideSummary> listGuides() {
        return guideService.listGuides();
    }

    @GetMapping("/{id}")
    public GuideDetail getGuide(@PathVariable String id) {
        return guideService.getGuide(id);
    }
}

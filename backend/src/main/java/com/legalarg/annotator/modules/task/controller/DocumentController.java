package com.legalarg.annotator.modules.task.controller;

import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.task.application.DocumentService;
import com.legalarg.annotator.modules.task.dto.DocumentImportResponse;
import com.legalarg.annotator.modules.task.dto.ExtractReasoningRequest;
import com.legalarg.annotator.modules.task.dto.ReasoningExtractionResponse;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * 004 文书导入与裁判理由提取接口。
 */
@RestController
@RequestMapping("/documents")
public class DocumentController {

    private final DocumentService documentService;

    public DocumentController(DocumentService documentService) {
        this.documentService = documentService;
    }

    @PostMapping("/import")
    public DocumentImportResponse importDocument(
            @RequestParam("file") MultipartFile file,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return documentService.importFile(file, currentUser);
    }

    @PostMapping("/extract-reasoning")
    public ReasoningExtractionResponse extractReasoning(
            @RequestBody ExtractReasoningRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return documentService.extractReasoning(request == null ? null : request.fullText(), currentUser);
    }
}

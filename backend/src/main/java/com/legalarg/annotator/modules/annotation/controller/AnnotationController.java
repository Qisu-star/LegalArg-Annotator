package com.legalarg.annotator.modules.annotation.controller;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.annotation.application.AnnotationService;
import com.legalarg.annotator.modules.annotation.application.ElementAnnotationService;
import com.legalarg.annotator.modules.annotation.application.RelationAnnotationService;
import com.legalarg.annotator.modules.annotation.dto.AnnotationSubmitResponse;
import com.legalarg.annotator.modules.annotation.dto.CuttingDraftRequest;
import com.legalarg.annotator.modules.annotation.dto.CuttingSubmitRequest;
import com.legalarg.annotator.modules.annotation.dto.ElementDraftRequest;
import com.legalarg.annotator.modules.annotation.dto.ElementSubmitRequest;
import com.legalarg.annotator.modules.annotation.dto.RelationDraftRequest;
import com.legalarg.annotator.modules.annotation.dto.RelationSubmitRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 006–009 三阶段通用标注草稿与提交接口。
 *
 * <p>请求体按 stage 使用不同的 Schema（contracts/openapi.yaml 的 oneOf）；控制器负责按
 * 当前 stage 反序列化为阶段 DTO，内容规则由对应阶段服务校验。</p>
 */
@RestController
@RequestMapping("/annotations")
public class AnnotationController {

    private final AnnotationService cuttingService;
    private final ElementAnnotationService elementService;
    private final RelationAnnotationService relationService;
    private final ObjectMapper objectMapper;

    public AnnotationController(
            AnnotationService cuttingService,
            ElementAnnotationService elementService,
            RelationAnnotationService relationService,
            ObjectMapper objectMapper) {
        this.cuttingService = cuttingService;
        this.elementService = elementService;
        this.relationService = relationService;
        this.objectMapper = objectMapper;
    }

    @GetMapping("/{taskId}/{docId}/{stage}/mine")
    public Object getMyState(
            @PathVariable String taskId,
            @PathVariable String docId,
            @PathVariable String stage,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return switch (stage) {
            case "cutting" -> cuttingService.getMyState(taskId, docId, stage, currentUser);
            case "element" -> elementService.getMyState(taskId, docId, stage, currentUser);
            case "relation" -> relationService.getMyState(taskId, docId, stage, currentUser);
            default -> throw stageMismatch();
        };
    }

    @PutMapping("/{taskId}/{docId}/{stage}/draft")
    public Object saveDraft(
            @PathVariable String taskId,
            @PathVariable String docId,
            @PathVariable String stage,
            @RequestBody JsonNode body,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return switch (stage) {
            case "cutting" -> cuttingService.saveDraft(
                    taskId, docId, stage, parse(body, CuttingDraftRequest.class), currentUser);
            case "element" -> elementService.saveDraft(
                    taskId, docId, stage, parse(body, ElementDraftRequest.class), currentUser);
            case "relation" -> relationService.saveDraft(
                    taskId, docId, stage, parse(body, RelationDraftRequest.class), currentUser);
            default -> throw stageMismatch();
        };
    }

    @PostMapping("/{taskId}/{docId}/{stage}/submit")
    public AnnotationSubmitResponse submit(
            @PathVariable String taskId,
            @PathVariable String docId,
            @PathVariable String stage,
            @RequestBody JsonNode body,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return switch (stage) {
            case "cutting" -> cuttingService.submit(
                    taskId, docId, stage, parse(body, CuttingSubmitRequest.class), currentUser);
            case "element" -> elementService.submit(
                    taskId, docId, stage, parse(body, ElementSubmitRequest.class), currentUser);
            case "relation" -> relationService.submit(
                    taskId, docId, stage, parse(body, RelationSubmitRequest.class), currentUser);
            default -> throw stageMismatch();
        };
    }

    private <T> T parse(JsonNode body, Class<T> type) {
        if (body == null || body.isNull()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "请求不能为空");
        }
        try {
            return objectMapper.treeToValue(body, type);
        } catch (JsonProcessingException | IllegalArgumentException exception) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "请求体格式非法");
        }
    }

    private static ApiException stageMismatch() {
        return new ApiException(HttpStatus.CONFLICT, "STAGE_MISMATCH", "不支持的标注阶段");
    }
}

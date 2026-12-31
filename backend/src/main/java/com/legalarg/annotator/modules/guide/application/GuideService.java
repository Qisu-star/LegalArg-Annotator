package com.legalarg.annotator.modules.guide.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.f4b6a3.ulid.UlidCreator;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.guide.domain.GuideTagExtractor;
import com.legalarg.annotator.modules.guide.dto.ExtractGuideResponse;
import com.legalarg.annotator.modules.guide.dto.GuideDetail;
import com.legalarg.annotator.modules.guide.dto.GuideSummary;
import com.legalarg.annotator.modules.guide.dto.PublishGuideRequest;
import com.legalarg.annotator.modules.guide.entity.Guide;
import com.legalarg.annotator.modules.guide.repository.GuideRepository;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 指南管理应用服务：提取预览、原子发布、列表、只读详情（003）。
 */
@Service
public class GuideService {

    private static final TypeReference<List<String>> STRING_LIST = new TypeReference<>() {
    };

    private final GuideRepository guideRepository;
    private final ObjectMapper objectMapper;

    public GuideService(GuideRepository guideRepository, ObjectMapper objectMapper) {
        this.guideRepository = guideRepository;
        this.objectMapper = objectMapper;
    }

    public ExtractGuideResponse extract(String content, CurrentUser currentUser) {
        requireAdmin(currentUser);
        if (content == null || content.isBlank()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "指南文本不能为空");
        }
        List<String> tags = GuideTagExtractor.extract(content);
        if (tags.isEmpty()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "无法从文本提取标签体系");
        }
        return new ExtractGuideResponse(tags);
    }

    @Transactional
    public GuideDetail publish(PublishGuideRequest request, CurrentUser currentUser) {
        requireAdmin(currentUser);
        if (request.name() == null || request.name().isBlank()
                || request.version() == null || request.version().isBlank()
                || request.content() == null || request.content().isBlank()
                || request.tags() == null || request.tags().isEmpty()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "名称、版本号、全文与标签体系不能为空");
        }
        Guide guide = new Guide();
        guide.setId(UlidCreator.getUlid().toString().toUpperCase());
        guide.setName(request.name().trim());
        guide.setVersion(request.version().trim());
        guide.setContent(request.content());
        guide.setTagsJson(writeTags(request.tags()));
        guide.setUsed(false);
        guide.setCreatedBy(currentUser.username());
        guide.setCreatedAt(LocalDateTime.now());
        guideRepository.insert(guide);
        return toDetail(guide);
    }

    public List<GuideSummary> listGuides() {
        List<Guide> guides = guideRepository.selectList(
                Wrappers.<Guide>lambdaQuery().orderByDesc(Guide::getCreatedAt));
        return guides.stream().map(this::toSummary).toList();
    }

    public GuideDetail getGuide(String id) {
        Guide guide = guideRepository.selectById(id);
        if (guide == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "指南不存在");
        }
        return toDetail(guide);
    }

    /**
     * 任务创建事务内标记指南已使用；调用方负责事务边界（REQUIRED 会加入调用方事务）。
     */
    @Transactional
    public void markUsed(String id) {
        Guide guide = guideRepository.selectById(id);
        if (guide == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "指南不存在");
        }
        if (!Boolean.TRUE.equals(guide.getUsed())) {
            guide.setUsed(true);
            guideRepository.updateById(guide);
        }
    }

    private void requireAdmin(CurrentUser currentUser) {
        if (currentUser == null || !currentUser.isAdmin()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "仅系统管理员可执行该操作");
        }
    }

    private GuideSummary toSummary(Guide guide) {
        return new GuideSummary(
                guide.getId(),
                guide.getName(),
                guide.getVersion(),
                Boolean.TRUE.equals(guide.getUsed()),
                guide.getCreatedBy(),
                guide.getCreatedAt() == null ? null : guide.getCreatedAt().toString(),
                summarize(guide.getContent()));
    }

    private GuideDetail toDetail(Guide guide) {
        return new GuideDetail(
                guide.getId(),
                guide.getName(),
                guide.getVersion(),
                Boolean.TRUE.equals(guide.getUsed()),
                guide.getCreatedBy(),
                guide.getCreatedAt() == null ? null : guide.getCreatedAt().toString(),
                summarize(guide.getContent()),
                guide.getContent(),
                readTags(guide.getTagsJson()));
    }

    private static String summarize(String content) {
        if (content == null) {
            return "";
        }
        String collapsed = content.trim().replaceAll("\\s+", " ");
        return collapsed.length() <= 48 ? collapsed : collapsed.substring(0, 48);
    }

    private String writeTags(List<String> tags) {
        try {
            return objectMapper.writeValueAsString(tags);
        } catch (JsonProcessingException exception) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "标签体系无法序列化");
        }
    }

    private List<String> readTags(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, STRING_LIST);
        } catch (JsonProcessingException exception) {
            return List.of();
        }
    }
}

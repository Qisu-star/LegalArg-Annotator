package com.legalarg.annotator.modules.guide.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.modules.guide.entity.Guide;
import com.legalarg.annotator.modules.guide.repository.GuideRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class GuideServiceUsageTest {

    private final GuideRepository guideRepository = mock(GuideRepository.class);
    private final GuideService guideService = new GuideService(guideRepository, new ObjectMapper());

    @Test
    @DisplayName("004 BR-08 任务创建调用 markUsed 将指南标记为已使用")
    void marksGuideUsed() {
        Guide guide = guide("G1", false);
        when(guideRepository.selectById("G1")).thenReturn(guide);

        guideService.markUsed("G1");

        assertTrue(guide.getUsed());
        verify(guideRepository).updateById(guide);
    }

    @Test
    @DisplayName("004 BR-08 已使用指南重复标记保持幂等")
    void alreadyUsedGuideIsIdempotent() {
        Guide guide = guide("G1", true);
        when(guideRepository.selectById("G1")).thenReturn(guide);

        guideService.markUsed("G1");

        verify(guideRepository, never()).updateById(any(Guide.class));
    }

    @Test
    @DisplayName("004 markUsed 遇到不存在指南返回 404")
    void missingGuideNotFound() {
        when(guideRepository.selectById("missing")).thenReturn(null);

        ApiException exception = assertThrows(ApiException.class, () -> guideService.markUsed("missing"));

        assertEquals(HttpStatus.NOT_FOUND, exception.getStatus());
    }

    private static Guide guide(String id, boolean used) {
        Guide guide = new Guide();
        guide.setId(id);
        guide.setName("指南");
        guide.setUsed(used);
        return guide;
    }
}

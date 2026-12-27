package com.legalarg.annotator.modules.guide.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.guide.dto.ExtractGuideResponse;
import com.legalarg.annotator.modules.guide.dto.GuideDetail;
import com.legalarg.annotator.modules.guide.dto.PublishGuideRequest;
import com.legalarg.annotator.modules.guide.entity.Guide;
import com.legalarg.annotator.modules.guide.repository.GuideRepository;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class GuideServiceTest {

    private static final CurrentUser ADMIN = new CurrentUser("id-admin", "admin", "admin", List.of());
    private static final CurrentUser NORMAL = new CurrentUser("id-n", "user01", "normal", List.of());

    @Mock
    private GuideRepository guideRepository;

    private GuideService service;

    @BeforeEach
    void setUp() {
        service = new GuideService(guideRepository, new ObjectMapper());
    }

    @Test
    @DisplayName("AC-03 普通用户提取/发布返回 403")
    void nonAdminForbidden() {
        assertThrows(ApiException.class, () -> service.extract("text", NORMAL));
        assertThrows(ApiException.class,
                () -> service.publish(new PublishGuideRequest("n", "v", "c", List.of("t"), null), NORMAL));
    }

    @Test
    @DisplayName("AC-01 提取返回候选标签")
    void extractReturnsTags() {
        ExtractGuideResponse response = service.extract("包含命题要素与支持关系", ADMIN);
        assertFalse(response.tags().isEmpty());
    }

    @Test
    @DisplayName("AC-06 空字段发布返回 422 且不入库")
    void emptyFieldsRejected() {
        ApiException exception = assertThrows(ApiException.class,
                () -> service.publish(new PublishGuideRequest("", "v", "c", List.of("t"), null), ADMIN));
        assertEquals("VALIDATION_FAILED", exception.getCode());
        verify(guideRepository, never()).insert(any(Guide.class));
    }

    @Test
    @DisplayName("AC-02 发布后详情与发布时标签一致")
    void publishPersistsAndReturnsDetail() {
        GuideDetail detail = service.publish(
                new PublishGuideRequest(" 名称 ", "v1", "全文内容", List.of("命题要素"), null), ADMIN);

        assertNotNull(detail.id());
        assertEquals("名称", detail.name());
        assertEquals(List.of("命题要素"), detail.tags());
        verify(guideRepository).insert(any(Guide.class));
    }

    @Test
    @DisplayName("AC-07 不存在的详情返回 404")
    void unknownGuideNotFound() {
        when(guideRepository.selectById("nope")).thenReturn(null);

        ApiException exception = assertThrows(ApiException.class, () -> service.getGuide("nope"));

        assertEquals("NOT_FOUND", exception.getCode());
    }
}

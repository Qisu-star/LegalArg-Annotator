package com.legalarg.annotator.modules.guide.domain;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class GuideTagExtractorTest {

    @Test
    @DisplayName("AC-01 从文本提取候选标签")
    void extractsTagsFromContent() {
        List<String> tags = GuideTagExtractor.extract("本指南包含命题要素与支持关系、反对关系。");
        assertTrue(tags.contains("命题要素"));
        assertTrue(tags.contains("支持（S）"));
        assertTrue(tags.contains("反对（A）"));
    }

    @Test
    @DisplayName("AC-01 空白文本返回空")
    void blankContentReturnsEmpty() {
        assertTrue(GuideTagExtractor.extract("   ").isEmpty());
        assertTrue(GuideTagExtractor.extract(null).isEmpty());
    }

    @Test
    @DisplayName("AC-06 无关键词文本返回空")
    void noKeywordReturnsEmpty() {
        assertTrue(GuideTagExtractor.extract("完全无关的文本内容").isEmpty());
    }
}

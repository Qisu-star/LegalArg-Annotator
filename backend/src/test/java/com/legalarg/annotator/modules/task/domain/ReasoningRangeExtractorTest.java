package com.legalarg.annotator.modules.task.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class ReasoningRangeExtractorTest {

    @Test
    @DisplayName("AC-03 普通裁判文书定位到本院认为之后、判决如下所在句子之前")
    void extractsOrdinaryJudgmentReasoning() {
        String text = "某案。\n\n本院认为，被告未付款，构成违约。\n\n判决如下：一、被告支付。";
        int expectedStart = text.indexOf("被告未付款");
        int expectedEnd = text.indexOf("。\n\n判决如下") + 1;

        ReasoningRangeExtractor.Result result = ReasoningRangeExtractor.extract(text);

        assertEquals(expectedStart, result.start());
        assertEquals(expectedEnd, result.end());
        assertEquals(text.substring(expectedStart, expectedEnd), result.text());
        assertTrue(result.warnings().isEmpty());
        assertEquals("被告未付款，构成违约。", result.text());
    }

    @Test
    @DisplayName("AC-03 排除与判决如下同一句的前文")
    void excludesWholeSentenceContainingEndMarker() {
        String text = "本院认为，被告违约。综上，判决如下：支付。";
        ReasoningRangeExtractor.Result result = ReasoningRangeExtractor.extract(text);

        assertEquals("被告违约。", result.text());
        assertTrue(result.warnings().isEmpty());
        assertEquals(0, result.end() - result.start() - result.text().length());
    }

    @Test
    @DisplayName("AC-03 起始处排除本院认为后的半角逗号与空白")
    void skipsHalfWidthCommaAndWhitespaceAfterMarker() {
        String text = "本院认为, 被告违约。判决如下：支付。";

        ReasoningRangeExtractor.Result result = ReasoningRangeExtractor.extract(text);

        assertEquals("被告违约。", result.text());
        assertTrue(result.warnings().isEmpty());
    }

    @Test
    @DisplayName("AC-03 指导性/参考案例按裁判理由节定位")
    void extractsGuidingCaseReasoningSection() {
        String text = """
                指导性案例
                裁判要点：
                要点内容。
                相关法条：
                某法第一条。
                基本案情：
                案情内容。
                裁判结果：
                结果内容。
                裁判理由：
                被告的行为构成违约，应承担责任。
                关联索引：
                索引内容。
                """;
        int expectedStart = text.indexOf("被告的行为构成违约");
        int expectedEnd = text.indexOf("\n关联索引");

        ReasoningRangeExtractor.Result result = ReasoningRangeExtractor.extract(text);

        assertEquals(expectedStart, result.start());
        assertEquals(expectedEnd, result.end());
        assertEquals("被告的行为构成违约，应承担责任。", result.text());
        assertTrue(result.warnings().isEmpty());
    }

    @Test
    @DisplayName("AC-03 无法找到标记时返回全文与 warning")
    void returnsFullTextWithWarningWhenMarkersMissing() {
        String text = "这是一份没有定位标记的合成文本。";

        ReasoningRangeExtractor.Result result = ReasoningRangeExtractor.extract(text);

        assertEquals(0, result.start());
        assertEquals(text.length(), result.end());
        assertEquals(text, result.text());
        assertEquals(1, result.warnings().size());
    }

    @Test
    @DisplayName("AC-03 缺少判决如下标记时返回 warning")
    void missingEndMarkerProducesWarning() {
        String text = "本院认为，被告违约。\n\n其余文本。";
        int expectedStart = text.indexOf("被告违约");

        ReasoningRangeExtractor.Result result = ReasoningRangeExtractor.extract(text);

        assertEquals(expectedStart, result.start());
        assertEquals(text.length(), result.end());
        assertTrue(result.warnings().stream().anyMatch(warning -> warning.contains("判决如下")));
    }

    @Test
    @DisplayName("AC-03 普通文书与裁判理由节混合标记时返回 warning 并保持可修改")
    void ambiguousMarkersProduceWarning() {
        String text = "裁判要点：\n要点。\n裁判结果：\n结果。\n裁判理由：\n本院认为，被告违约。\n关联索引：\n索引。";

        ReasoningRangeExtractor.Result result = ReasoningRangeExtractor.extract(text);

        assertEquals("本院认为，被告违约。", result.text());
        assertTrue(result.warnings().stream().anyMatch(warning -> warning.contains("并存")));
        assertEquals("本院认为，被告违约。", text.substring(result.start(), result.end()));
    }

    @Test
    @DisplayName("AC-03 空全文被拒绝")
    void rejectsBlankText() {
        assertThrows(IllegalArgumentException.class, () -> ReasoningRangeExtractor.extract("  \n "));
    }
}

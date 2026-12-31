package com.legalarg.annotator.modules.task.domain;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 裁判理由范围定位（004 BR-05 / AC-03）。
 *
 * <p>普通裁判文书：取“本院认为”之后（排除其后紧接的逗号）、“判决如下”所在句子之前的文本；
 * 指导性案例/参考案例：取“裁判理由”节的正文。定位失败或存在混合标记时，
 * 返回可直接人工修改的范围与 warning，不静默截取错误范围。</p>
 */
public final class ReasoningRangeExtractor {

    private static final String ORDINARY_START_MARKER = "本院认为";
    private static final String ORDINARY_END_MARKER = "判决如下";
    private static final String GUIDING_HEADING_NAME = "裁判理由";

    /** 节标题单独成行（允许冒号与行尾空白）；用行级边界避免命中正文中的普通词。 */
    private static final Pattern GUIDING_HEADING = Pattern.compile(
            "(?m)^[\\t ]*裁判理由[\\t ]*[：:]?[\\t ]*\\r?$");
    private static final Pattern SECTION_HEADING = Pattern.compile(
            "(?m)^[\\t ]*(裁判要点|裁判要旨|相关法条|基本案情|裁判结果|关联索引|裁判理由)[\\t ]*[：:]?[\\t ]*\\r?$");
    private static final Pattern OTHER_GUIDING_HEADING = Pattern.compile(
            "(?m)^[\\t ]*(裁判要点|裁判要旨|相关法条|基本案情|裁判结果|关联索引)[\\t ]*[：:]?[\\t ]*\\r?$");

    private ReasoningRangeExtractor() {
    }

    public static Result extract(String fullText) {
        if (fullText == null || fullText.isBlank()) {
            throw new IllegalArgumentException("文书全文不能为空");
        }

        boolean hasGuidingHeading = GUIDING_HEADING.matcher(fullText).find();
        boolean hasOtherGuidingHeading = OTHER_GUIDING_HEADING.matcher(fullText).find();
        boolean hasOrdinaryMarker = fullText.contains(ORDINARY_START_MARKER);

        if (hasGuidingHeading && (hasOtherGuidingHeading || !hasOrdinaryMarker)) {
            return extractGuidingSection(fullText, hasOrdinaryMarker);
        }
        if (hasOrdinaryMarker) {
            return extractOrdinary(fullText, hasGuidingHeading);
        }
        if (hasGuidingHeading) {
            return extractGuidingSection(fullText, false);
        }
        return fullTextWithWarning(fullText, "未找到“本院认为”或“裁判理由”标记，已返回全文，请人工确认裁判理由范围。");
    }

    private static Result extractOrdinary(String fullText, boolean hasGuidingHeading) {
        int markerIndex = fullText.indexOf(ORDINARY_START_MARKER);
        if (markerIndex < 0) {
            return fullTextWithWarning(fullText, "未找到“本院认为”起始标记，已返回全文，请人工确认裁判理由范围。");
        }
        int start = skipReasoningPrefix(
                fullText, markerIndex + ORDINARY_START_MARKER.length());
        int endMarkerIndex = fullText.indexOf(ORDINARY_END_MARKER, start);
        List<String> warnings = new ArrayList<>();
        if (hasGuidingHeading) {
            warnings.add("检测到“裁判理由”节与普通裁判文书标记并存，已按普通裁判文书规则提取，请人工核对。");
        }

        int rawEnd;
        if (endMarkerIndex < 0) {
            rawEnd = fullText.length();
            warnings.add("未找到“判决如下”结束标记，已选至全文末尾，请人工核对。");
        } else {
            rawEnd = startOfSentenceContaining(fullText, start, endMarkerIndex);
        }
        int end = trimTrailingWhitespace(fullText, start, rawEnd);
        if (end <= start) {
            warnings.add("未定位到非空的裁判理由范围，已返回全文，请人工确认。");
            return new Result(0, fullText.length(), fullText, warnings);
        }
        return new Result(start, end, fullText.substring(start, end), warnings);
    }

    private static Result extractGuidingSection(String fullText, boolean hasOrdinaryMarker) {
        Matcher heading = GUIDING_HEADING.matcher(fullText);
        if (!heading.find()) {
            return fullTextWithWarning(fullText, "未找到“裁判理由”节，已返回全文，请人工确认。");
        }
        int start = skipLeadingWhitespace(fullText, heading.end(), fullText.length());
        int end = findNextSectionStart(fullText, start);
        end = trimTrailingWhitespace(fullText, start, end);
        List<String> warnings = new ArrayList<>();
        if (hasOrdinaryMarker) {
            warnings.add("检测到“裁判理由”节与普通裁判文书标记并存，已按“裁判理由”节提取，请人工核对。");
        }
        if (end <= start) {
            warnings.add("“裁判理由”节为空，已返回全文，请人工确认。");
            return new Result(0, fullText.length(), fullText, warnings);
        }
        return new Result(start, end, fullText.substring(start, end), warnings);
    }

    private static Result fullTextWithWarning(String fullText, String warning) {
        return new Result(0, fullText.length(), fullText, List.of(warning));
    }

    private static int findNextSectionStart(String fullText, int fromIndex) {
        Matcher matcher = SECTION_HEADING.matcher(fullText);
        int position = fromIndex;
        while (matcher.find(position)) {
            if (!GUIDING_HEADING_NAME.equals(matcher.group(1))) {
                return matcher.start();
            }
            position = matcher.end();
        }
        return fullText.length();
    }

    /**
     * “判决如下”所在句子的起始位置：从结束标记向前找到最近的句末标点或换行。
     * 这样既排除结束标记，也排除与它同一句的前文。
     */
    private static int startOfSentenceContaining(String fullText, int lowerBound, int endMarkerIndex) {
        for (int i = endMarkerIndex - 1; i >= lowerBound; i--) {
            char current = fullText.charAt(i);
            if (isSentenceBoundary(current)) {
                return i + 1;
            }
        }
        return lowerBound;
    }

    private static boolean isSentenceBoundary(char current) {
        return current == '。' || current == '！' || current == '？' || current == '；'
                || current == '!' || current == '?' || current == ';'
                || current == '\n' || current == '\r';
    }

    private static int skipLeadingWhitespace(String text, int start, int limit) {
        int index = start;
        while (index < limit && Character.isWhitespace(text.charAt(index))) {
            index++;
        }
        return index;
    }

    /** “本院认为”之后紧接的逗号（全角或半角）不属于裁判理由正文。 */
    private static int skipReasoningPrefix(String text, int start) {
        int index = skipLeadingWhitespace(text, start, text.length());
        if (index < text.length() && (text.charAt(index) == '，' || text.charAt(index) == ',')) {
            index = skipLeadingWhitespace(text, index + 1, text.length());
        }
        return index;
    }

    private static int trimTrailingWhitespace(String text, int start, int end) {
        int index = end;
        while (index > start && Character.isWhitespace(text.charAt(index - 1))) {
            index--;
        }
        return index;
    }

    public record Result(int start, int end, String text, List<String> warnings) {
    }
}

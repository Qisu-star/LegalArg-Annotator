package com.legalarg.annotator.modules.guide.domain;

import java.util.List;

/**
 * 指南标签体系规则式提取（003 BR-03）：基于关键词的确定性提取，不接外部模型。
 * 标签口径后续与 B 侧对齐；本实现为可替换的占位规则。
 */
public final class GuideTagExtractor {

    private GuideTagExtractor() {
    }

    private record Candidate(String tag, String[] keywords) {
    }

    private static final List<Candidate> CANDIDATES = List.of(
            new Candidate("非命题要素", new String[]{"非命题要素", "非命题"}),
            new Candidate("命题要素", new String[]{"命题要素"}),
            new Candidate("支持（S）", new String[]{"支持", "支持关系"}),
            new Candidate("反对（A）", new String[]{"反对", "反对关系"}),
            new Candidate("匹配（M）", new String[]{"匹配", "匹配关系"}),
            new Candidate("组合（J）", new String[]{"组合", "组合关系"}),
            new Candidate("同一（I）", new String[]{"同一", "同一关系"}));

    public static List<String> extract(String content) {
        if (content == null || content.isBlank()) {
            return List.of();
        }
        return CANDIDATES.stream()
                .filter(candidate -> containsAny(content, candidate.keywords()))
                .map(Candidate::tag)
                .distinct()
                .toList();
    }

    private static boolean containsAny(String content, String[] keywords) {
        for (String keyword : keywords) {
            if (content.contains(keyword)) {
                return true;
            }
        }
        return false;
    }
}

package com.legalarg.annotator.common.annotation;

import java.util.ArrayList;
import java.util.List;

/**
 * 预切片段边界派生（与前端 domain/cutting.ts 的 deriveCandidateBoundaries 同口径）：
 * 引号外的句号/分号（。；;）产生一级边界，逗号仅作二级考查点；偏移为全文绝对 UTF-16 位置。
 */
public final class PrecutBoundaryDeriver {

    private PrecutBoundaryDeriver() {
    }

    public static List<Integer> derivePrimaryBoundaries(String text, int baseOffset) {
        if (text == null || text.isEmpty()) {
            return List.of();
        }
        List<Integer> boundaries = new ArrayList<>();
        char quote = 0;
        for (int index = 0; index < text.length(); index++) {
            char current = text.charAt(index);
            if (quote != 0) {
                if ((quote == '“' && current == '”') || (quote == '"' && current == '"')) {
                    quote = 0;
                }
                continue;
            }
            if (current == '“' || current == '"') {
                quote = current;
                continue;
            }
            if (current == '。' || current == '；' || current == ';') {
                boundaries.add(baseOffset + index + 1);
            }
        }
        return boundaries;
    }

    /** 裁判理由范围 [start, end) 内部的一级边界（不含端点），升序。 */
    public static List<Integer> deriveForRange(String fullText, int start, int end) {
        if (fullText == null || start < 0 || end > fullText.length() || start >= end) {
            return List.of();
        }
        List<Integer> boundaries = new ArrayList<>();
        for (Integer position : derivePrimaryBoundaries(fullText.substring(start, end), start)) {
            if (position > start && position < end) {
                boundaries.add(position);
            }
        }
        return boundaries;
    }
}

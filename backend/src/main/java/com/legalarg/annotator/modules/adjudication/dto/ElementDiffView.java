package com.legalarg.annotator.modules.adjudication.dto;

import java.util.List;

/**
 * 要素差异项：同一要素 key 在不同提交中存在不同标签组合。id 形如 element:&lt;key&gt;。
 */
public record ElementDiffView(
        String id,
        String key,
        int seq,
        List<ElementDiffOptionView> options) {
}

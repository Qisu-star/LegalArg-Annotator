package com.legalarg.annotator.modules.adjudication.dto;

import java.util.List;

/**
 * 要素差异项中的一个标签组合选项及来源版本。
 */
public record ElementDiffOptionView(
        String primaryTag,
        String subType,
        List<String> versionIds) {
}

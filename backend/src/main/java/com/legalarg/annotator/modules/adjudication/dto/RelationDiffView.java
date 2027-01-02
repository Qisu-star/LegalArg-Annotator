package com.legalarg.annotator.modules.adjudication.dto;

import java.util.List;

/**
 * 关系差异项：某规范化表达式在部分提交中存在、另一部分不存在。
 * id 形如 relation:&lt;index&gt;（按当前差异返回顺序，1 起）。
 */
public record RelationDiffView(
        String id,
        String normalizedExpression,
        List<String> versionIds) {
}

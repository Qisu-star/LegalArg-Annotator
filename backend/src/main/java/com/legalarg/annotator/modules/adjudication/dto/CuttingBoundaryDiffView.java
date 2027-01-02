package com.legalarg.annotator.modules.adjudication.dto;

import java.util.List;

/**
 * 切割阶段边界差异项：某边界位置在部分提交中存在、另一部分不存在。
 * id 形如 boundary:&lt;position&gt;，用于打回批注定位。
 */
public record CuttingBoundaryDiffView(
        String id,
        int position,
        List<String> versionIdsWith,
        List<String> versionIdsWithout) {
}

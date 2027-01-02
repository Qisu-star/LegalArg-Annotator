package com.legalarg.annotator.common.export;

import java.util.Collection;
import java.util.List;
import java.util.Map;

/**
 * 005 管理员任务管理使用的导出记录摘要端口；由 export 模块实现。
 */
public interface ExportSummaryQuery {

    Map<String, List<ExportSummaryItem>> findByTaskIds(Collection<String> taskIds);
}

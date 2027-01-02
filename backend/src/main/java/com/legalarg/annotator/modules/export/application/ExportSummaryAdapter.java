package com.legalarg.annotator.modules.export.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.legalarg.annotator.common.export.ExportSummaryItem;
import com.legalarg.annotator.common.export.ExportSummaryQuery;
import com.legalarg.annotator.modules.export.entity.ExportRecord;
import com.legalarg.annotator.modules.export.repository.ExportRecordRepository;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * 005 管理员任务管理导出摘要端口实现；只返回格式/状态/创建时间，不返回文件名、内容或地址。
 */
@Service
public class ExportSummaryAdapter implements ExportSummaryQuery {

    private final ExportRecordRepository repository;

    public ExportSummaryAdapter(ExportRecordRepository repository) {
        this.repository = repository;
    }

    @Override
    public Map<String, List<ExportSummaryItem>> findByTaskIds(Collection<String> taskIds) {
        if (taskIds == null || taskIds.isEmpty()) {
            return Map.of();
        }
        return repository.selectList(
                        Wrappers.<ExportRecord>lambdaQuery()
                                .in(ExportRecord::getTaskId, taskIds)
                                .orderByDesc(ExportRecord::getCreatedAt))
                .stream()
                .collect(Collectors.groupingBy(
                        ExportRecord::getTaskId,
                        LinkedHashMap::new,
                        Collectors.mapping(record -> new ExportSummaryItem(
                                record.getFormat(),
                                record.getStatus(),
                                record.getCreatedAt() == null ? null : record.getCreatedAt().toString()),
                                Collectors.toList())));
    }
}

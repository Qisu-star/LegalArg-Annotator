package com.legalarg.annotator.common.adjudication;

import java.util.Optional;

/**
 * 005 我的任务查询裁定入口状态的只读端口；由 adjudication 模块实现。
 */
public interface AdjudicationTaskStateQuery {

    Optional<AdjudicationTaskState> findActiveDraft(String taskId, String docId, String stage);

    Optional<AdjudicationTaskState> findLatestRejected(String taskId, String docId, String stage);
}

package com.legalarg.annotator.common.annotation;

import java.util.Optional;

/**
 * 裁定模块向标注/导出模块提供的只读端口：某文书某阶段最新已确认的统一版本。
 */
public interface ConfirmedStageSnapshotQuery {

    Optional<ConfirmedStageSnapshotView> findConfirmed(String taskId, String docId, String stage);
}

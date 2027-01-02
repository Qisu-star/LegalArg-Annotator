package com.legalarg.annotator.common.annotation;

import java.util.Optional;

/**
 * 最终关系裁定结果只读端口；由 adjudication 模块实现，012 导出/结果使用。
 */
public interface FinalAnnotatedResultQuery {

    Optional<FinalAnnotatedResult> findFinal(String taskId, String docId);
}

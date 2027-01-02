package com.legalarg.annotator.common.annotation;

import java.util.Set;

/**
 * 裁定确认后把本次参与的当前有效提交版本标记为 adopted/rejected 的端口。
 * 实现在 annotation 模块，避免 adjudication 直接访问标注版本表。
 */
public interface AnnotationVersionAdoption {

    void markAdjudicated(
            String taskId,
            String docId,
            String stage,
            Set<String> adoptedVersionIds);
}

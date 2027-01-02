package com.legalarg.annotator.common.annotation;

import java.util.List;

/**
 * 标注模块向裁定模块提供的只读查询端口：当前各标注员的有效提交。
 *
 * <p>实现放在 annotation 模块；接口位于公共层以避免 annotation/adjudication 模块循环依赖。
 * 只返回当前有效版本，不返回历史版本、草稿或其他阶段内容。</p>
 */
public interface SubmittedAnnotationQuery {

    List<SubmittedAnnotationView> findCurrentSubmissions(String taskId, String docId, String stage);
}

package com.legalarg.annotator.common.annotation;

/**
 * 共享标注规则校验失败（标签、关系元数/方向/引用等）。
 *
 * <p>由调用方（教学等模块）转换为对应 HTTP 错误码，领域层不依赖框架。</p>
 */
public class AnnotationRuleException extends RuntimeException {

    public AnnotationRuleException(String message) {
        super(message);
    }
}

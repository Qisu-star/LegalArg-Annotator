package com.legalarg.annotator.common.api;

import java.util.Map;

/**
 * 统一错误响应体：{code, message, details?}。
 */
public record ApiError(String code, String message, Map<String, Object> details) {

    public ApiError(String code, String message) {
        this(code, message, null);
    }
}

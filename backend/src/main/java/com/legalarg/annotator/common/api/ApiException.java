package com.legalarg.annotator.common.api;

import org.springframework.http.HttpStatus;

/**
 * 携带 HTTP 状态码与业务错误码的异常；由 {@link GlobalExceptionHandler} 统一转换。
 */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String code;

    public ApiException(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }
}

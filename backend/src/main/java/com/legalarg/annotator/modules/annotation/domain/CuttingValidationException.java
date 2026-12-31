package com.legalarg.annotator.modules.annotation.domain;

/**
 * 切割单元结构或无损校验失败（006/007）。
 */
public class CuttingValidationException extends RuntimeException {

    public CuttingValidationException(String message) {
        super(message);
    }
}

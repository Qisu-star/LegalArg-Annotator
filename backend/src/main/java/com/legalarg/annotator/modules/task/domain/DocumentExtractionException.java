package com.legalarg.annotator.modules.task.domain;

/**
 * 文书文件类型不支持、损坏或无法解析。
 */
public class DocumentExtractionException extends RuntimeException {

    public DocumentExtractionException(String message) {
        super(message);
    }

    public DocumentExtractionException(String message, Throwable cause) {
        super(message, cause);
    }
}

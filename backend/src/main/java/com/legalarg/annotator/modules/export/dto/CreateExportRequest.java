package com.legalarg.annotator.modules.export.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 012 发起导出请求。数据格式（XLSX/JSON）不需要 diagramUploadId；图片格式必须引用
 * 同任务、同格式、同一参与者、未过期且未使用的图示上传批次。
 */
public class CreateExportRequest {

    private String format;
    private String fileName;
    private String requestId;
    private String diagramUploadId;
    private final Map<String, Object> unknownFields = new LinkedHashMap<>();

    public String getFormat() {
        return format;
    }

    public void setFormat(String format) {
        this.format = format;
    }

    public String getFileName() {
        return fileName;
    }

    public void setFileName(String fileName) {
        this.fileName = fileName;
    }

    public String getRequestId() {
        return requestId;
    }

    public void setRequestId(String requestId) {
        this.requestId = requestId;
    }

    public String getDiagramUploadId() {
        return diagramUploadId;
    }

    public void setDiagramUploadId(String diagramUploadId) {
        this.diagramUploadId = diagramUploadId;
    }

    @JsonAnySetter
    public void captureUnknown(String name, Object value) {
        unknownFields.put(name, value);
    }

    @JsonIgnore
    public boolean hasUnknownFields() {
        return !unknownFields.isEmpty();
    }

    @JsonIgnore
    public Map<String, Object> getUnknownFields() {
        return unknownFields;
    }
}

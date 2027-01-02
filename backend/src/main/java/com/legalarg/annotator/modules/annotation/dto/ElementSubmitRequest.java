package com.legalarg.annotator.modules.annotation.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 要素阶段提交请求（008）；requestId 按 006 通用规则 5 分钟幂等。
 */
public class ElementSubmitRequest {

    private String requestId;
    private List<ElementAssignmentRequest> elements;
    private final Map<String, Object> unknownFields = new LinkedHashMap<>();

    public String getRequestId() {
        return requestId;
    }

    public void setRequestId(String requestId) {
        this.requestId = requestId;
    }

    public List<ElementAssignmentRequest> getElements() {
        return elements;
    }

    public void setElements(List<ElementAssignmentRequest> elements) {
        this.elements = elements;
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

package com.legalarg.annotator.modules.annotation.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 要素阶段草稿保存请求（008）。草稿可只包含部分分配，但不能新增/删除要素或修改边界。
 */
public class ElementDraftRequest {

    private List<ElementAssignmentRequest> elements;
    private final Map<String, Object> unknownFields = new LinkedHashMap<>();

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

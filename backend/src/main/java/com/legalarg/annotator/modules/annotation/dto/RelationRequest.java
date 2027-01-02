package com.legalarg.annotator.modules.annotation.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 关系草稿/提交中的一条关系（009）。关系 key 由客户端提供且版本内唯一。
 */
public class RelationRequest {

    private String key;
    private String kind;
    private List<RelationOperandRequest> operands;
    private final Map<String, Object> unknownFields = new LinkedHashMap<>();

    public String getKey() {
        return key;
    }

    public void setKey(String key) {
        this.key = key;
    }

    public String getKind() {
        return kind;
    }

    public void setKind(String kind) {
        this.kind = kind;
    }

    public List<RelationOperandRequest> getOperands() {
        return operands;
    }

    public void setOperands(List<RelationOperandRequest> operands) {
        this.operands = operands;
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

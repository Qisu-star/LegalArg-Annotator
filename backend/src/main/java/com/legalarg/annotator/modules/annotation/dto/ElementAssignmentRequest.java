package com.legalarg.annotator.modules.annotation.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 要素草稿/提交中的一个要素标签分配（008）。key 必须来自统一切割快照，不能携带边界/顺序字段。
 */
public class ElementAssignmentRequest {

    private String key;
    private String primaryTag;
    private String subType;
    private final Map<String, Object> unknownFields = new LinkedHashMap<>();

    public String getKey() {
        return key;
    }

    public void setKey(String key) {
        this.key = key;
    }

    public String getPrimaryTag() {
        return primaryTag;
    }

    public void setPrimaryTag(String primaryTag) {
        this.primaryTag = primaryTag;
    }

    public String getSubType() {
        return subType;
    }

    public void setSubType(String subType) {
        this.subType = subType;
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

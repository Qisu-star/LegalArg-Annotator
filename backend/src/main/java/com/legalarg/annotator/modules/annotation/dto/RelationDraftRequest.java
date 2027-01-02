package com.legalarg.annotator.modules.annotation.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 关系阶段草稿请求（009）：relations 与 layout 共同保存；layout 原样存储，不反向改关系。
 */
public class RelationDraftRequest {

    private List<RelationRequest> relations;
    private JsonNode layout;
    private final Map<String, Object> unknownFields = new LinkedHashMap<>();

    public List<RelationRequest> getRelations() {
        return relations;
    }

    public void setRelations(List<RelationRequest> relations) {
        this.relations = relations;
    }

    public JsonNode getLayout() {
        return layout;
    }

    public void setLayout(JsonNode layout) {
        this.layout = layout;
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

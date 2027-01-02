package com.legalarg.annotator.modules.adjudication.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 裁定拼装草稿（010）：result 为服务端校验的最终内容；selections/edits 原样持久化供
 * 工作台恢复逐项选择与手工编辑状态（服务端不以此拼装）。
 */
public class AdjudicationDraftRequest {

    private AdjudicationResultRequest result;
    private JsonNode selections;
    private JsonNode edits;
    private final Map<String, Object> unknownFields = new LinkedHashMap<>();

    public AdjudicationResultRequest getResult() {
        return result;
    }

    public void setResult(AdjudicationResultRequest result) {
        this.result = result;
    }

    public JsonNode getSelections() {
        return selections;
    }

    public void setSelections(JsonNode selections) {
        this.selections = selections;
    }

    public JsonNode getEdits() {
        return edits;
    }

    public void setEdits(JsonNode edits) {
        this.edits = edits;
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

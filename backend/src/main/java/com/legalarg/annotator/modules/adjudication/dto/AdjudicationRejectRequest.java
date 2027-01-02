package com.legalarg.annotator.modules.adjudication.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 011 全部打回请求；comments 可选，每条批注都需通过目标归属校验。
 */
public class AdjudicationRejectRequest {

    private List<AdjudicationCommentRequest> comments;
    private final Map<String, Object> unknownFields = new LinkedHashMap<>();

    public List<AdjudicationCommentRequest> getComments() {
        return comments;
    }

    public void setComments(List<AdjudicationCommentRequest> comments) {
        this.comments = comments;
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

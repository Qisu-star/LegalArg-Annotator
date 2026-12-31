package com.legalarg.annotator.modules.annotation.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 切割阶段草稿请求（006 BR-02/BR-03）。
 */
public class CuttingDraftRequest {

    private List<CuttingUnitRequest> units;
    private final Map<String, Object> unknownFields = new LinkedHashMap<>();

    public List<CuttingUnitRequest> getUnits() {
        return units;
    }

    public void setUnits(List<CuttingUnitRequest> units) {
        this.units = units;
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

package com.legalarg.annotator.modules.annotation.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 切割阶段提交请求（006/007）；requestId 在服务端按 5 分钟窗口幂等。
 */
public class CuttingSubmitRequest {

    private String requestId;
    private List<CuttingUnitRequest> units;
    private final Map<String, Object> unknownFields = new LinkedHashMap<>();

    public String getRequestId() {
        return requestId;
    }

    public void setRequestId(String requestId) {
        this.requestId = requestId;
    }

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

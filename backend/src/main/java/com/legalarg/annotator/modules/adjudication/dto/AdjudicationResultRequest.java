package com.legalarg.annotator.modules.adjudication.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 裁定草稿中的拼装结果（010）。按裁定阶段只允许 units / elements / relations+layout 之一；
 * 阶段校验由服务完成，未知字段被捕获后拒绝。
 */
public class AdjudicationResultRequest {

    private List<Unit> units;
    private List<Element> elements;
    private List<Relation> relations;
    private JsonNode layout;
    private final Map<String, Object> unknownFields = new LinkedHashMap<>();

    public List<Unit> getUnits() {
        return units;
    }

    public void setUnits(List<Unit> units) {
        this.units = units;
    }

    public List<Element> getElements() {
        return elements;
    }

    public void setElements(List<Element> elements) {
        this.elements = elements;
    }

    public List<Relation> getRelations() {
        return relations;
    }

    public void setRelations(List<Relation> relations) {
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

    public static class Unit {

        private Integer start;
        private Integer end;
        private final Map<String, Object> unknownFields = new LinkedHashMap<>();

        public Integer getStart() {
            return start;
        }

        public void setStart(Integer start) {
            this.start = start;
        }

        public Integer getEnd() {
            return end;
        }

        public void setEnd(Integer end) {
            this.end = end;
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

    public static class Element {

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

    public static class Relation {

        private String key;
        private String kind;
        private List<Operand> operands;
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

        public List<Operand> getOperands() {
            return operands;
        }

        public void setOperands(List<Operand> operands) {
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

    public static class Operand {

        private String kind;
        private String key;
        private final Map<String, Object> unknownFields = new LinkedHashMap<>();

        public String getKind() {
            return kind;
        }

        public void setKind(String kind) {
            this.kind = kind;
        }

        public String getKey() {
            return key;
        }

        public void setKey(String key) {
            this.key = key;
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
}

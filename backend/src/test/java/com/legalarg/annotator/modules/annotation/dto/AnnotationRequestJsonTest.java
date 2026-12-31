package com.legalarg.annotator.modules.annotation.dto;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class AnnotationRequestJsonTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    @DisplayName("007 AC-08 顶层额外的要素/关系/图示字段会被捕获而非静默忽略")
    void capturesUnknownTopLevelFields() throws Exception {
        CuttingSubmitRequest request = objectMapper.readValue(
                "{\"requestId\":\"REQ1\",\"units\":[{\"start\":0,\"end\":4}],"
                        + "\"elements\":[{\"label\":\"GM\"}],\"diagram\":{\"nodes\":[]}}",
                CuttingSubmitRequest.class);

        assertTrue(request.hasUnknownFields());
        assertTrue(request.getUnknownFields().containsKey("elements"));
        assertTrue(request.getUnknownFields().containsKey("diagram"));
        assertFalse(request.getUnits().get(0).hasUnknownFields());
    }

    @Test
    @DisplayName("切割单元内的额外字段也会被捕获")
    void capturesUnknownUnitFields() throws Exception {
        CuttingDraftRequest request = objectMapper.readValue(
                "{\"units\":[{\"start\":0,\"end\":4,\"label\":\"GM\"}]}",
                CuttingDraftRequest.class);

        assertTrue(request.getUnits().get(0).hasUnknownFields());
        assertTrue(request.getUnits().get(0).getUnknownFields().containsKey("label"));
    }
}

package com.legalarg.annotator.common.web;

import java.time.Instant;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/health")
public class HealthController {

    private static final String SERVICE_NAME = "legalarg-annotator";

    @GetMapping
    public HealthResponse health() {
        return new HealthResponse("ok", SERVICE_NAME, Instant.now().toString());
    }

    public record HealthResponse(String status, String service, String timestamp) {
    }
}

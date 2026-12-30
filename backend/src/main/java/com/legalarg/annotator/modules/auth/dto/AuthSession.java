package com.legalarg.annotator.modules.auth.dto;

public record AuthSession(String accessToken, AuthUser user) {
}

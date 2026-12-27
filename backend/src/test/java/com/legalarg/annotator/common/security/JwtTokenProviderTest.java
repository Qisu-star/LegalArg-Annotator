package com.legalarg.annotator.common.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class JwtTokenProviderTest {

    private final JwtTokenProvider provider = new JwtTokenProvider(
            "change-me-to-a-long-random-secret-at-least-32-bytes", 3600L);

    @Test
    @DisplayName("AC-03 签发后解析往返一致")
    void issueAndParseRoundTrip() {
        CurrentUser user = new CurrentUser(
                "01J0000000000000000000000001", "user01", "normal", List.of("teacher"));
        String token = provider.issue(user);
        CurrentUser parsed = provider.parse(token);

        assertEquals("01J0000000000000000000000001", parsed.id());
        assertEquals("user01", parsed.username());
        assertEquals("normal", parsed.accountType());
        assertEquals(List.of("teacher"), parsed.permissions());
    }

    @Test
    @DisplayName("AC-06 无效令牌解析失败")
    void invalidTokenThrows() {
        assertThrows(Exception.class, () -> provider.parse("not-a-valid-token"));
    }
}

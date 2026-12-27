package com.legalarg.annotator.common.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.List;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * JWT 签发与解析（001 BR-03）。HS256；声明包含账号类型与权限位，
 * 权限判定以后端当前用户数据为准（002 BR-06）。
 */
@Component
public class JwtTokenProvider {

    private final SecretKey key;
    private final long expirySeconds;

    public JwtTokenProvider(
            @Value("${app.jwt.secret}") String secret,
            @Value("${app.jwt.expiry-seconds:86400}") long expirySeconds) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.expirySeconds = expirySeconds;
    }

    public String issue(CurrentUser user) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(user.id())
                .claim("username", user.username())
                .claim("accountType", user.accountType())
                .claim("permissions", user.permissions())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(expirySeconds, ChronoUnit.SECONDS)))
                .signWith(key)
                .compact();
    }

    public CurrentUser parse(String token) {
        Claims claims = Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
        String id = claims.getSubject();
        String username = claims.get("username", String.class);
        String accountType = claims.get("accountType", String.class);
        if (id == null || username == null || accountType == null) {
            throw new IllegalArgumentException("令牌缺少必要声明");
        }
        return new CurrentUser(id, username, accountType, permissionsOf(claims));
    }

    private static List<String> permissionsOf(Claims claims) {
        Object value = claims.get("permissions");
        if (value instanceof List<?> list) {
            return list.stream().map(String::valueOf).toList();
        }
        return List.of();
    }
}

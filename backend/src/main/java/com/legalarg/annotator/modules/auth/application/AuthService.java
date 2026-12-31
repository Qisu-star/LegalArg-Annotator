package com.legalarg.annotator.modules.auth.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.github.f4b6a3.ulid.UlidCreator;
import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.common.security.JwtTokenProvider;
import com.legalarg.annotator.modules.auth.dto.AuthSession;
import com.legalarg.annotator.modules.auth.dto.AuthUser;
import com.legalarg.annotator.modules.auth.dto.LoginRequest;
import com.legalarg.annotator.modules.auth.dto.RegisterRequest;
import com.legalarg.annotator.modules.user.domain.PermissionPolicy;
import com.legalarg.annotator.modules.user.entity.User;
import com.legalarg.annotator.modules.user.repository.UserRepository;
import java.time.LocalDateTime;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 认证应用服务：注册、登录、退出（001）。
 */
@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    private static final String ACCOUNT_NORMAL = "normal";

    /** 用于恒定时间比较的占位哈希（内容无意义），避免“用户不存在”与“密码错误”的时序差异。 */
    private static final String DUMMY_HASH =
            "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider tokenProvider;

    public AuthService(
            UserRepository userRepository, PasswordEncoder passwordEncoder, JwtTokenProvider tokenProvider) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenProvider = tokenProvider;
    }

    @Transactional
    public AuthUser register(RegisterRequest request) {
        String username = request.username().trim();
        if (username.isEmpty() || request.password() == null || request.password().isEmpty()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "用户名与密码不能为空");
        }
        Long count = userRepository.selectCount(Wrappers.<User>lambdaQuery().eq(User::getUsername, username));
        if (count != null && count > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "ACCOUNT_TAKEN", "该用户名已被占用");
        }
        LocalDateTime now = LocalDateTime.now();
        User user = new User();
        user.setId(UlidCreator.getUlid().toString().toUpperCase());
        user.setUsername(username);
        user.setDisplayName(null);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setAccountType(ACCOUNT_NORMAL);
        user.setPermissions("");
        user.setCreatedAt(now);
        user.setUpdatedAt(now);
        userRepository.insert(user);
        return toAuthUser(user);
    }

    public AuthSession login(LoginRequest request) {
        String username = request.username() == null ? "" : request.username().trim();
        if (username.isEmpty() || request.password() == null) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", "用户名与密码不能为空");
        }
        User user = userRepository.selectOne(Wrappers.<User>lambdaQuery().eq(User::getUsername, username));
        String hash = user == null ? DUMMY_HASH : user.getPasswordHash();
        boolean matches = passwordEncoder.matches(request.password(), hash);
        if (user == null || !matches) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "用户名或密码错误");
        }
        String token = tokenProvider.issue(toCurrentUser(user));
        return new AuthSession(token, toAuthUser(user));
    }

    public void logout(CurrentUser currentUser) {
        // 无状态 JWT：服务端只记录退出动作，不维护吊销名单（001 已知限制）。
        if (currentUser != null) {
            log.info("用户退出登录: userId={}, username={}", currentUser.id(), currentUser.username());
        }
    }

    private CurrentUser toCurrentUser(User user) {
        return new CurrentUser(
                user.getId(), user.getUsername(), user.getAccountType(),
                PermissionPolicy.parse(user.getPermissions()));
    }

    private AuthUser toAuthUser(User user) {
        return new AuthUser(
                user.getId(),
                user.getUsername(),
                user.getDisplayName(),
                user.getAccountType(),
                PermissionPolicy.parse(user.getPermissions()));
    }
}

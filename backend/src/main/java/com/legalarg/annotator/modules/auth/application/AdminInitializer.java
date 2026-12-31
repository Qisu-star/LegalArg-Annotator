package com.legalarg.annotator.modules.auth.application;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.github.f4b6a3.ulid.UlidCreator;
import com.legalarg.annotator.modules.user.entity.User;
import com.legalarg.annotator.modules.user.repository.UserRepository;
import java.time.LocalDateTime;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 启动引导初始管理员（待确认项 #4 落地口径）。仅当库中不存在管理员时创建；
 * 默认密码来自配置（{@code app.bootstrap.admin.password}），生产部署前必须修改。
 */
@Component
public class AdminInitializer implements ApplicationRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final String username;
    private final String password;
    private final String displayName;

    public AdminInitializer(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            @Value("${app.bootstrap.admin.username:admin}") String username,
            @Value("${app.bootstrap.admin.password}") String password,
            @Value("${app.bootstrap.admin.display-name:平台管理员}") String displayName) {
        if (password == null || password.isBlank()) {
            throw new IllegalStateException(
                    "ADMIN_PASSWORD 未配置；请在环境变量或仓库根 .env 中设置至少 12 位的初始管理员密码");
        }
        if (password.equals("LegalArg2026")) {
            throw new IllegalStateException("ADMIN_PASSWORD 不能使用旧演示默认密码 LegalArg2026；请设置独立的管理员密码");
        }
        if (password.length() < 12) {
            throw new IllegalStateException("ADMIN_PASSWORD 长度不足 12 位；请设置更强的初始管理员密码");
        }
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.username = username;
        this.password = password;
        this.displayName = displayName;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        Long adminCount = userRepository.selectCount(
                Wrappers.<User>lambdaQuery().eq(User::getAccountType, "admin"));
        if (adminCount != null && adminCount > 0) {
            return;
        }
        LocalDateTime now = LocalDateTime.now();
        User admin = new User();
        admin.setId(UlidCreator.getUlid().toString().toUpperCase());
        admin.setUsername(username);
        admin.setDisplayName(displayName);
        admin.setPasswordHash(passwordEncoder.encode(password));
        admin.setAccountType("admin");
        admin.setPermissions("");
        admin.setCreatedAt(now);
        admin.setUpdatedAt(now);
        userRepository.insert(admin);
    }
}

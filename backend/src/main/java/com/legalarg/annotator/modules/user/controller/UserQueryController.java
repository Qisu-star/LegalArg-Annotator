package com.legalarg.annotator.modules.user.controller;

import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.user.application.UserQueryService;
import com.legalarg.annotator.modules.user.dto.AssignableUserPage;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 人员候选查询接口（004 / D-02）；实现位于 C 的 user 模块，B 的任务创建页面消费。
 */
@RestController
@RequestMapping("/users")
public class UserQueryController {

    private final UserQueryService userQueryService;

    public UserQueryController(UserQueryService userQueryService) {
        this.userQueryService = userQueryService;
    }

    @GetMapping("/assignable")
    public AssignableUserPage listAssignableUsers(
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return userQueryService.listAssignableUsers(q, page, pageSize, currentUser);
    }
}

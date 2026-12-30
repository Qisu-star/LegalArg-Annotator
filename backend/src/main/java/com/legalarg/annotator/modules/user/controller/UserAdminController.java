package com.legalarg.annotator.modules.user.controller;

import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.user.application.UserAdminService;
import com.legalarg.annotator.modules.user.dto.AdminUserSummary;
import com.legalarg.annotator.modules.user.dto.UpdateTagsRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/users")
public class UserAdminController {

    private final UserAdminService userAdminService;

    public UserAdminController(UserAdminService userAdminService) {
        this.userAdminService = userAdminService;
    }

    @GetMapping
    public List<AdminUserSummary> listUsers(@AuthenticationPrincipal CurrentUser currentUser) {
        return userAdminService.listUsers(currentUser);
    }

    @PatchMapping("/{id}/tags")
    public AdminUserSummary updateTags(
            @PathVariable String id,
            @Valid @RequestBody UpdateTagsRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return userAdminService.updateTags(id, request, currentUser);
    }
}

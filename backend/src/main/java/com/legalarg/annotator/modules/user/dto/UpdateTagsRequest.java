package com.legalarg.annotator.modules.user.dto;

import jakarta.validation.constraints.NotNull;
import java.util.List;

public record UpdateTagsRequest(@NotNull(message = "权限位字段不能缺失") List<String> permissions) {
}

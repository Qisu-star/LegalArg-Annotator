package com.legalarg.annotator.modules.user.domain;

import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * 权限位互斥规则（002 BR-03 / BR-04）。
 * 允许组合：空集、{student}、{teacher}、{expert}、{teacher, expert}；学生与教师、专家互斥。
 */
public final class PermissionPolicy {

    public static final String STUDENT = "student";
    public static final String TEACHER = "teacher";
    public static final String EXPERT = "expert";

    public static final List<String> CANONICAL_ORDER = List.of(STUDENT, TEACHER, EXPERT);

    private static final Set<Set<String>> ALLOWED = Set.of(
            Set.of(),
            Set.of(STUDENT),
            Set.of(TEACHER),
            Set.of(EXPERT),
            Set.of(TEACHER, EXPERT));

    private PermissionPolicy() {
    }

    /**
     * 是否合法权限位组合（含空集）；未知权限位视为非法。
     */
    public static boolean isValid(List<String> permissions) {
        if (permissions == null || permissions.isEmpty()) {
            return true;
        }
        Set<String> unique = new HashSet<>(permissions);
        if (unique.size() != permissions.size()) {
            return false;
        }
        return ALLOWED.contains(unique);
    }

    /**
     * 按规范顺序序列化为逗号分隔串；空集合返回空串。
     */
    public static String serialize(List<String> permissions) {
        if (permissions == null || permissions.isEmpty()) {
            return "";
        }
        return CANONICAL_ORDER.stream()
                .filter(permissions::contains)
                .collect(Collectors.joining(","));
    }

    /**
     * 逗号分隔权限位串 → 去重列表。
     */
    public static List<String> parse(String csv) {
        if (csv == null || csv.isBlank()) {
            return List.of();
        }
        return Arrays.stream(csv.split(","))
                .map(String::trim)
                .filter(part -> !part.isEmpty())
                .distinct()
                .toList();
    }
}

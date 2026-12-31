package com.legalarg.annotator.modules.user.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class PermissionPolicyTest {

    @Test
    @DisplayName("AC-04 允许的权限位组合")
    void allowsValidCombinations() {
        assertTrue(PermissionPolicy.isValid(List.of()));
        assertTrue(PermissionPolicy.isValid(List.of("student")));
        assertTrue(PermissionPolicy.isValid(List.of("teacher")));
        assertTrue(PermissionPolicy.isValid(List.of("expert")));
        assertTrue(PermissionPolicy.isValid(List.of("teacher", "expert")));
    }

    @Test
    @DisplayName("AC-04 学生与教师、专家互斥")
    void rejectsMutuallyExclusiveCombinations() {
        assertFalse(PermissionPolicy.isValid(List.of("student", "teacher")));
        assertFalse(PermissionPolicy.isValid(List.of("student", "expert")));
        assertFalse(PermissionPolicy.isValid(List.of("student", "teacher", "expert")));
    }

    @Test
    @DisplayName("AC-07 未知权限位非法")
    void rejectsUnknownPermissions() {
        assertFalse(PermissionPolicy.isValid(List.of("boss")));
        assertFalse(PermissionPolicy.isValid(List.of("teacher", "boss")));
    }

    @Test
    @DisplayName("契约 uniqueItems：重复权限位非法")
    void rejectsDuplicatePermissions() {
        assertFalse(PermissionPolicy.isValid(List.of("teacher", "teacher")));
        assertFalse(PermissionPolicy.isValid(List.of("teacher", "expert", "teacher")));
        assertFalse(PermissionPolicy.isValid(List.of("student", "student")));
    }

    @Test
    @DisplayName("AC-05 null 与空集合法")
    void treatsNullAsEmpty() {
        assertTrue(PermissionPolicy.isValid(null));
    }

    @Test
    @DisplayName("序列化与解析往返一致")
    void serializeAndParseRoundTrip() {
        assertEquals("", PermissionPolicy.serialize(List.of()));
        assertTrue(PermissionPolicy.parse("").isEmpty());
        assertEquals(List.of("teacher", "expert"), PermissionPolicy.parse("teacher,expert"));
        assertEquals("teacher,expert", PermissionPolicy.serialize(List.of("expert", "teacher")));
    }
}

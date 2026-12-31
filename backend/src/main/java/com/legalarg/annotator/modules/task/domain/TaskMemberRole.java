package com.legalarg.annotator.modules.task.domain;

/**
 * 任务成员角色；同一用户可在同一任务中拥有多个角色。
 */
public enum TaskMemberRole {
    CREATOR("creator"),
    ANNOTATOR("annotator"),
    ADJUDICATOR("adjudicator"),
    EXPERT("expert");

    private final String value;

    TaskMemberRole(String value) {
        this.value = value;
    }

    public String value() {
        return value;
    }
}

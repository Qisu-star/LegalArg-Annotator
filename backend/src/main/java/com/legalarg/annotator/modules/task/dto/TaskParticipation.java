package com.legalarg.annotator.modules.task.dto;

import java.time.LocalDateTime;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * 任务参与者与元数据（010/011/012 的权限与结果读取使用）。
 */
public record TaskParticipation(
        String taskId,
        String name,
        String creatorId,
        String guideId,
        String status,
        LocalDateTime completedAt,
        List<String> annotatorIds,
        List<String> adjudicatorIds,
        List<String> expertIds) {

    public Set<String> participantIds() {
        Set<String> result = new LinkedHashSet<>();
        if (creatorId != null) {
            result.add(creatorId);
        }
        result.addAll(annotatorIds);
        result.addAll(adjudicatorIds);
        result.addAll(expertIds);
        return result;
    }

    public boolean isAnnotator(String userId) {
        return annotatorIds.contains(userId);
    }

    public boolean isAdjudicator(String userId) {
        return adjudicatorIds.contains(userId);
    }

    public boolean isExpert(String userId) {
        return expertIds.contains(userId);
    }
}

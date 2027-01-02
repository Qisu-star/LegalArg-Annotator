package com.legalarg.annotator.modules.export.application;

import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.task.application.TaskStageGateway;
import com.legalarg.annotator.modules.task.dto.TaskParticipation;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * 012 结果/导出权限的统一入口：仅任务参与者（creator/annotator/adjudicator/expert），
 * 管理员与非参与者均为 403；任务未完成时结果/导出/上传为 409 TASK_NOT_COMPLETED。
 */
@Component
public class ExportAccessGuard {

    private final TaskStageGateway taskStageGateway;

    public ExportAccessGuard(TaskStageGateway taskStageGateway) {
        this.taskStageGateway = taskStageGateway;
    }

    public TaskParticipation requireParticipant(String taskId, CurrentUser currentUser) {
        requireOrdinary(currentUser);
        TaskParticipation participation = taskStageGateway.getTaskParticipation(taskId);
        if (!participation.participantIds().contains(currentUser.id())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "仅任务参与者可访问结果与导出");
        }
        return participation;
    }

    public TaskParticipation requireCompletedParticipant(String taskId, CurrentUser currentUser) {
        TaskParticipation participation = requireParticipant(taskId, currentUser);
        if (!"completed".equals(participation.status())) {
            throw new ApiException(HttpStatus.CONFLICT, "TASK_NOT_COMPLETED", "任务尚未完成，暂不可查看结果或导出");
        }
        return participation;
    }

    /**
     * 串行化同一任务的导出创建；必须在外层事务内调用。
     */
    public void lockTask(String taskId) {
        taskStageGateway.lockTask(taskId);
    }

    public static void requireOrdinary(CurrentUser currentUser) {
        if (currentUser == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "请先登录");
        }
        if (currentUser.isAdmin() || !"normal".equals(currentUser.accountType())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "系统管理员不可访问结果内容或下载导出");
        }
    }
}

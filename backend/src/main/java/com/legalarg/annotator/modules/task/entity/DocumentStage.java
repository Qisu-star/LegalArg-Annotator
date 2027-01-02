package com.legalarg.annotator.modules.task.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.LocalDateTime;

/**
 * 文书阶段状态（004 起）。创建任务时只初始化当前切割阶段，后续阶段在阶段确认时建立。
 */
@TableName("document_stage")
public class DocumentStage {

    @TableId
    private String id;
    private String taskId;
    private String docId;
    private String stage;
    private String stageStatus;
    private Boolean stageLocked;
    private LocalDateTime adjudicationStartedAt;
    private Integer adjudicationRound;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getTaskId() {
        return taskId;
    }

    public void setTaskId(String taskId) {
        this.taskId = taskId;
    }

    public String getDocId() {
        return docId;
    }

    public void setDocId(String docId) {
        this.docId = docId;
    }

    public String getStage() {
        return stage;
    }

    public void setStage(String stage) {
        this.stage = stage;
    }

    public String getStageStatus() {
        return stageStatus;
    }

    public void setStageStatus(String stageStatus) {
        this.stageStatus = stageStatus;
    }

    public Boolean getStageLocked() {
        return stageLocked;
    }

    public void setStageLocked(Boolean stageLocked) {
        this.stageLocked = stageLocked;
    }

    public LocalDateTime getAdjudicationStartedAt() {
        return adjudicationStartedAt;
    }

    public void setAdjudicationStartedAt(LocalDateTime adjudicationStartedAt) {
        this.adjudicationStartedAt = adjudicationStartedAt;
    }

    public Integer getAdjudicationRound() {
        return adjudicationRound;
    }

    public void setAdjudicationRound(Integer adjudicationRound) {
        this.adjudicationRound = adjudicationRound;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }
}

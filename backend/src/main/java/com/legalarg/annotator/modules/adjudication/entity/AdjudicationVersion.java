package com.legalarg.annotator.modules.adjudication.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.LocalDateTime;

/**
 * 裁定工作记录与裁定版本（010/011）。
 *
 * <p>一次裁定一条记录：start 创建 draft，confirm 转为 confirmed，reject/cancel 转为
 * rejected/cancelled；新裁定新建记录。status 可由契约的 adjudicationVersionId 统一引用。</p>
 */
@TableName("adjudication_version")
public class AdjudicationVersion {

    @TableId
    private String id;
    private String taskId;
    private String docId;
    private String stage;
    private String baseVersionId;
    private String status;
    private String resultJson;
    private String selectionsJson;
    private String editsJson;
    private String snapshotJson;
    private String adjudicatorId;
    private String transferredExpertId;
    private LocalDateTime transferredAt;
    private LocalDateTime startedAt;
    private LocalDateTime finishedAt;
    private LocalDateTime confirmedAt;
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

    public String getBaseVersionId() {
        return baseVersionId;
    }

    public void setBaseVersionId(String baseVersionId) {
        this.baseVersionId = baseVersionId;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getResultJson() {
        return resultJson;
    }

    public void setResultJson(String resultJson) {
        this.resultJson = resultJson;
    }

    public String getSelectionsJson() {
        return selectionsJson;
    }

    public void setSelectionsJson(String selectionsJson) {
        this.selectionsJson = selectionsJson;
    }

    public String getEditsJson() {
        return editsJson;
    }

    public void setEditsJson(String editsJson) {
        this.editsJson = editsJson;
    }

    public String getSnapshotJson() {
        return snapshotJson;
    }

    public void setSnapshotJson(String snapshotJson) {
        this.snapshotJson = snapshotJson;
    }

    public String getAdjudicatorId() {
        return adjudicatorId;
    }

    public void setAdjudicatorId(String adjudicatorId) {
        this.adjudicatorId = adjudicatorId;
    }

    public String getTransferredExpertId() {
        return transferredExpertId;
    }

    public void setTransferredExpertId(String transferredExpertId) {
        this.transferredExpertId = transferredExpertId;
    }

    public LocalDateTime getTransferredAt() {
        return transferredAt;
    }

    public void setTransferredAt(LocalDateTime transferredAt) {
        this.transferredAt = transferredAt;
    }

    public LocalDateTime getStartedAt() {
        return startedAt;
    }

    public void setStartedAt(LocalDateTime startedAt) {
        this.startedAt = startedAt;
    }

    public LocalDateTime getFinishedAt() {
        return finishedAt;
    }

    public void setFinishedAt(LocalDateTime finishedAt) {
        this.finishedAt = finishedAt;
    }

    public LocalDateTime getConfirmedAt() {
        return confirmedAt;
    }

    public void setConfirmedAt(LocalDateTime confirmedAt) {
        this.confirmedAt = confirmedAt;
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

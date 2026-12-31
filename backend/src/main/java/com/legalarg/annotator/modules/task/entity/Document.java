package com.legalarg.annotator.modules.task.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.LocalDateTime;

/**
 * 任务文书（004/005）：保存最终全文与用户确认的裁判理由范围。
 */
@TableName("document")
public class Document {

    @TableId
    private String id;
    private String taskId;
    private String name;
    private String fullText;
    private Integer reasoningStart;
    private Integer reasoningEnd;
    private Integer sortOrder;
    private LocalDateTime createdAt;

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

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getFullText() {
        return fullText;
    }

    public void setFullText(String fullText) {
        this.fullText = fullText;
    }

    public Integer getReasoningStart() {
        return reasoningStart;
    }

    public void setReasoningStart(Integer reasoningStart) {
        this.reasoningStart = reasoningStart;
    }

    public Integer getReasoningEnd() {
        return reasoningEnd;
    }

    public void setReasoningEnd(Integer reasoningEnd) {
        this.reasoningEnd = reasoningEnd;
    }

    public Integer getSortOrder() {
        return sortOrder;
    }

    public void setSortOrder(Integer sortOrder) {
        this.sortOrder = sortOrder;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}

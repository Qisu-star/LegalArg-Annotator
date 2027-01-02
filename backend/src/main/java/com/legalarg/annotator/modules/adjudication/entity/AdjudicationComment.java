package com.legalarg.annotator.modules.adjudication.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.LocalDateTime;

/**
 * 打回批注（011）。仅由 reject 创建；正文文本列名避免与 SQL TEXT 类型混淆。
 */
@TableName("comment")
public class AdjudicationComment {

    @TableId
    private String id;
    private String adjudicationId;
    private String targetType;
    private String targetRef;
    private String commentText;
    private String authorId;
    private LocalDateTime createdAt;

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getAdjudicationId() {
        return adjudicationId;
    }

    public void setAdjudicationId(String adjudicationId) {
        this.adjudicationId = adjudicationId;
    }

    public String getTargetType() {
        return targetType;
    }

    public void setTargetType(String targetType) {
        this.targetType = targetType;
    }

    public String getTargetRef() {
        return targetRef;
    }

    public void setTargetRef(String targetRef) {
        this.targetRef = targetRef;
    }

    public String getCommentText() {
        return commentText;
    }

    public void setCommentText(String commentText) {
        this.commentText = commentText;
    }

    public String getAuthorId() {
        return authorId;
    }

    public void setAuthorId(String authorId) {
        this.authorId = authorId;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}

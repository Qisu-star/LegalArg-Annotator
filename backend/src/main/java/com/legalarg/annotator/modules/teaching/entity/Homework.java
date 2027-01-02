package com.legalarg.annotator.modules.teaching.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.LocalDateTime;

/**
 * 教学作业（014）。教学独立域，不进入正式任务/标注/裁定表。
 */
@TableName("homework")
public class Homework {

    @TableId
    private String id;
    private String title;
    private String type;
    private String status;
    private String guideId;
    private String guideName;
    private String guideVersion;
    private String guideTagsJson;
    private String teacherId;
    private String documentName;
    private String fullText;
    private Integer reasoningStart;
    private Integer reasoningEnd;
    private String precutBoundariesJson;
    private String fixedElementsJson;
    private String referenceAnswerJson;
    private LocalDateTime createdAt;

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getGuideId() {
        return guideId;
    }

    public void setGuideId(String guideId) {
        this.guideId = guideId;
    }

    public String getGuideName() {
        return guideName;
    }

    public void setGuideName(String guideName) {
        this.guideName = guideName;
    }

    public String getGuideVersion() {
        return guideVersion;
    }

    public void setGuideVersion(String guideVersion) {
        this.guideVersion = guideVersion;
    }

    public String getGuideTagsJson() {
        return guideTagsJson;
    }

    public void setGuideTagsJson(String guideTagsJson) {
        this.guideTagsJson = guideTagsJson;
    }

    public String getTeacherId() {
        return teacherId;
    }

    public void setTeacherId(String teacherId) {
        this.teacherId = teacherId;
    }

    public String getDocumentName() {
        return documentName;
    }

    public void setDocumentName(String documentName) {
        this.documentName = documentName;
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

    public String getPrecutBoundariesJson() {
        return precutBoundariesJson;
    }

    public void setPrecutBoundariesJson(String precutBoundariesJson) {
        this.precutBoundariesJson = precutBoundariesJson;
    }

    public String getFixedElementsJson() {
        return fixedElementsJson;
    }

    public void setFixedElementsJson(String fixedElementsJson) {
        this.fixedElementsJson = fixedElementsJson;
    }

    public String getReferenceAnswerJson() {
        return referenceAnswerJson;
    }

    public void setReferenceAnswerJson(String referenceAnswerJson) {
        this.referenceAnswerJson = referenceAnswerJson;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}

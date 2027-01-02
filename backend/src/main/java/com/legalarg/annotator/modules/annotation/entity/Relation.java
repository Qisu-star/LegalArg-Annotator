package com.legalarg.annotator.modules.annotation.entity;

import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;

/**
 * 关系版本中的关系（009）；kind 为最外层运算符，operandsJson 保存操作数数组。
 */
@TableName("relation")
public class Relation {

    @TableId
    private String id;
    private String versionId;
    @TableField("relation_key")
    private String relationKey;
    private String kind;
    private String operandsJson;
    private Integer seq;

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getVersionId() {
        return versionId;
    }

    public void setVersionId(String versionId) {
        this.versionId = versionId;
    }

    public String getRelationKey() {
        return relationKey;
    }

    public void setRelationKey(String relationKey) {
        this.relationKey = relationKey;
    }

    public String getKind() {
        return kind;
    }

    public void setKind(String kind) {
        this.kind = kind;
    }

    public String getOperandsJson() {
        return operandsJson;
    }

    public void setOperandsJson(String operandsJson) {
        this.operandsJson = operandsJson;
    }

    public Integer getSeq() {
        return seq;
    }

    public void setSeq(Integer seq) {
        this.seq = seq;
    }
}

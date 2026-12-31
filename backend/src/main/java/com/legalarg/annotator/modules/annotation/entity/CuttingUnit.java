package com.legalarg.annotator.modules.annotation.entity;

import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;

/**
 * 切割单元（006/007）；start/end 是文书全文上的绝对偏移，seq 在版本内从 1 开始。
 */
@TableName("cutting_unit")
public class CuttingUnit {

    @TableId
    private String id;
    private String versionId;
    @TableField("`start`")
    private Integer start;
    @TableField("`end`")
    private Integer end;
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

    public Integer getStart() {
        return start;
    }

    public void setStart(Integer start) {
        this.start = start;
    }

    public Integer getEnd() {
        return end;
    }

    public void setEnd(Integer end) {
        this.end = end;
    }

    public Integer getSeq() {
        return seq;
    }

    public void setSeq(Integer seq) {
        this.seq = seq;
    }
}

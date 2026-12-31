package com.legalarg.annotator.modules.task.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalarg.annotator.modules.task.entity.DocumentStage;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface DocumentStageRepository extends BaseMapper<DocumentStage> {
}

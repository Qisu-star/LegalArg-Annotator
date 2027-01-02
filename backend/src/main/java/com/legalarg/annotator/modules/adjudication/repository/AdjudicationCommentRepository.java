package com.legalarg.annotator.modules.adjudication.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalarg.annotator.modules.adjudication.entity.AdjudicationComment;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface AdjudicationCommentRepository extends BaseMapper<AdjudicationComment> {
}

package com.legalarg.annotator.modules.adjudication.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalarg.annotator.modules.adjudication.entity.AdjudicationVersion;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface AdjudicationVersionRepository extends BaseMapper<AdjudicationVersion> {
}

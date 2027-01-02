package com.legalarg.annotator.modules.adjudication.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalarg.annotator.modules.adjudication.entity.SourceMapping;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface SourceMappingRepository extends BaseMapper<SourceMapping> {
}

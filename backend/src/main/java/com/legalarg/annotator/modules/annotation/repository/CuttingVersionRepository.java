package com.legalarg.annotator.modules.annotation.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalarg.annotator.modules.annotation.entity.CuttingVersion;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface CuttingVersionRepository extends BaseMapper<CuttingVersion> {
}

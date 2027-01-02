package com.legalarg.annotator.modules.annotation.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalarg.annotator.modules.annotation.entity.AnnotationVersion;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface AnnotationVersionRepository extends BaseMapper<AnnotationVersion> {
}

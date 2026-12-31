package com.legalarg.annotator.modules.annotation.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalarg.annotator.modules.annotation.entity.AnnotationSlot;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface AnnotationSlotRepository extends BaseMapper<AnnotationSlot> {
}

package com.legalarg.annotator.modules.annotation.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalarg.annotator.modules.annotation.entity.Element;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface ElementRepository extends BaseMapper<Element> {
}

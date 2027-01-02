package com.legalarg.annotator.modules.teaching.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalarg.annotator.modules.teaching.entity.Homework;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface HomeworkRepository extends BaseMapper<Homework> {
}

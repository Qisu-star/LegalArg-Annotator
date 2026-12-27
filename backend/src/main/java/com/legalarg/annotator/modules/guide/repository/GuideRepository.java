package com.legalarg.annotator.modules.guide.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalarg.annotator.modules.guide.entity.Guide;
import org.apache.ibatis.annotations.Mapper;

/**
 * 指南数据访问（003）。
 */
@Mapper
public interface GuideRepository extends BaseMapper<Guide> {
}

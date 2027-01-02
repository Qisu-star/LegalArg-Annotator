package com.legalarg.annotator.common.idempotency;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface RequestIdempotencyRepository extends BaseMapper<RequestIdempotency> {
}

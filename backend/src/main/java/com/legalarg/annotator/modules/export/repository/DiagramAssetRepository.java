package com.legalarg.annotator.modules.export.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalarg.annotator.modules.export.entity.DiagramAsset;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface DiagramAssetRepository extends BaseMapper<DiagramAsset> {
}

package com.legalarg.annotator.modules.export.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalarg.annotator.modules.export.entity.DiagramUpload;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface DiagramUploadRepository extends BaseMapper<DiagramUpload> {
}

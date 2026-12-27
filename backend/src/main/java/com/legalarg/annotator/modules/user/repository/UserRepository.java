package com.legalarg.annotator.modules.user.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalarg.annotator.modules.user.entity.User;
import org.apache.ibatis.annotations.Mapper;

/**
 * 用户数据访问；由 C 的 user 模块拥有，auth 与 user 应用服务复用（架构 §2.4）。
 */
@Mapper
public interface UserRepository extends BaseMapper<User> {
}

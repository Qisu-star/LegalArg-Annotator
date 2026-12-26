# 2026-12-26 17:31 — [001/002/003/014/015/016] 阶段 0 C 部分平台与教学后端骨架 / 数据草案 / 接口清单

- 填写人：徐若楠（代号 C）/ Doubao
- 分支 / 提交：未提交（工作区改动；建议按规范开 `docs/stage0-platform-teaching-c` 分支后随 PR 合入）
- 关联 Spec / AC：specs/platform/001、002、003；specs/teaching/014、015、016（阶段 0 梳理，未实现业务规则，不宣称验收）
- 完成内容：
  - 阅读 Spec 001–003、014–016，对齐现有后端骨架、契约 auth 草案、前端占位页与路由 / 权限口径。
  - 输出阶段 0 计划文档 `plans/2026-12-26-stage0-platform-teaching-c.md`：auth / user / guide / teaching 四模块骨架、数据表与 Flyway 迁移草案（user / guide / homework / submission）、接口清单草案、与 A/B 的边界及契约待确认项。
  - 建立后端 `modules/` 模块根包骨架：`auth`、`user`、`guide`、`teaching`（各含 `package-info.java`；controller / application / domain / repository / dto / entity 分层子包阶段 1 再落地，避免空包堆积）。
- 验证：未运行后端构建 / 测试——当前 shell 的 PATH 未配置 `java` / `mvn` / `node` / `pnpm`（JDK 25 位于 `~/.jdks/openjdk-25.0.2`，未发现 Maven）；本次仅新增计划文档与无行为的包骨架，未改动契约、前端与既有业务代码。
- 遗留 / 下一步：计划第 5 节待确认项（用户标识与名称、权限位存储、指南标签 JSON、作业 / 作答 Schema、正确率精度与空值、JWT 细节、文书引用边界）提交项目组评审；阶段 1 从 001 认证后端（注册 / 登录 / 密码哈希 / JWT）与契约对齐、真实适配器联调开始；开工前先确认 JDK 17（或 25 兼容）与 Maven 环境并跑 `mvn test`。

# 2026-12-26 22:52 — [阶段0] 验收与契约决策（主键 / 人员候选 / requestId / 图示上传）

- 填写人：A / DeepSeek Harness
- 分支 / 提交：docs/stage0-acceptance / 本次提交（docs(stage0): 完成阶段0验收并统一契约口径）
- 关联 Spec / AC：阶段 0（M0）文档与骨架验收；影响 Spec 001、002、004、006、010、012、015；不宣称任何产品 AC 已验收
- 完成内容：
  - 完成阶段 0 验收记录 `plans/2026-12-26-stage0-acceptance.md`：阶段 0 的文档、骨架与首批 UI 交付验收通过；B/C 业务实现与各 Spec 仍待后续。
  - D-01：统一所有业务主键为 `char(26)` ULID；`user.username` 改为唯一登录账号、`display_name` 可空；`guide`/`homework`/`submission` 不再使用 `BIGINT` 主键；OpenAPI `AuthUser` 改为 `id`（ULID）、`username`、`displayName`、`accountType`、`permissions`；前端 mock、账号区展示与测试同步，界面显示 `displayName || username`。
  - D-02：`GET /users/assignable` 归 C 的 user 模块实现，B 通过应用服务/契约消费；契约补充普通用户候选、`expertEligible`、`q` 与分页。
  - D-03：明确 `requestId` 只对 006 提交、010 开始裁定/确认、012 发起导出、015 学生提交强制，作为 JSON 请求体字段（1–128 字符），5 分钟幂等；其他写操作不要求。同步 `architecture.md`、`specs/README.md` 与 OpenAPI `RequestId` 组件。
  - D-04：补充 012 图示上传契约 `POST /tasks/{taskId}/exports/diagram-assets`（multipart：format/files；返回 uploadId/assets/expiresAt；30 分钟有效；仅同任务/格式/参与者一次使用）；更新 `specs/export/012-result-view-and-export.md` 的 BR-11、AC-12 与契约影响；服务端仍不重绘图形，JPG 由前端转码上传。
  - D-05：确认 B 负责 004/005/012 页面接线（A 提供模板），C 负责 002/003/014–016 页面接线，A 负责 001、006–011、013、契约与集成；在 B/C 阶段 0 计划顶部添加指向验收记录的注记，不重写其原文。
  - 更新 `CLAUDE.md`：每次开发前先读 `logs/` 下相关最近日志并运行 `git status` 确认工作区；一并提交用户本地 CLAUDE.md 的 Prettier Markdown 表格格式调整（内容结构不变）。
  - `contracts/openapi.yaml` 升级为 0.3.0，并重新生成 `frontend/src/api/schema.d.ts`。
- 验证：`mvn test` exit 0（仅既有后端测试）；`pnpm run test` 5 个测试文件 29 条通过；`pnpm run build` exit 0；`openapi-typescript` 重新生成 exit 0。尚未有 001 真实认证、004–012 业务实现或 E2E 可验收。
- 遗留 / 下一步：C 在阶段 1 写迁移前按 D-01/D-02 修订其阶段 0 计划和数据库草案（尤其是用户/指南/教学 ULID 主键、assignable 实现）；B 按验收注记更新自己的计划状态；权限位存储、标签/作业 JSON、裁定快照细节等未纳入本次专门决议的项在对应 Spec 开工前评审；A 的 004/005/012 UI 模板仍需后续交付。

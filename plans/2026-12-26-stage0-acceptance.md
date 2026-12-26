# 2026-12-26 · 阶段 0（M0）验收与契约决策

- 验收人 / 记录：A / DeepSeek Harness
- 分支：`docs/stage0-acceptance`（从 `origin/main` `1a72abc` 创建）
- 关联交付：A 的 Spec 001 UI（PR #2，已合并）；C 的平台与教学阶段 0（PR #4，已合并）；B 的标注 / 裁定 / 导出阶段 0（PR #5，已合并）
- 关联基线：需求 v1.1、设计 v1.3、指南 v1.2、[`specs/`](../specs/README.md)、[`architecture.md`](../architecture.md)、[`contracts/openapi.yaml`](../contracts/openapi.yaml)
- 状态：阶段 0 文档与骨架交付验收通过；本记录不是产品级 Spec 验收，也不把 Spec 状态自动改为“已确认 / 已验收”。

## 1. 验收范围与结论

本次验收针对阶段 0 的**文档、契约草案、模块骨架和首批 UI**，不验收 001–016 的业务实现：

- A：Spec 001 的 UI 模板已交付并合并；后端仍为 mock 认证。
- B：task / annotation / adjudication / export 的模块设计（717 行）、数据与接口草案、四个模块的分层包 `package-info` 骨架已交付并合并；无业务实现。
- C：auth / user / guide / teaching 的模块设计、数据与接口草案、四个模块根包 `package-info` 骨架已交付并合并；无业务实现。
- 合并后的 `origin/main` 上，后端 `mvn test` exit 0，前端 `pnpm test` 29 条通过、`pnpm build` exit 0；均只覆盖既有工程测试与 001 UI 模板，不代表业务功能实现。

**结论：阶段 0 的文档与骨架交付验收通过。** 阶段 1 可以开始准备 001 的真实认证后端与 004 的契约/迁移草案；在 C 按本记录修订主键、B/C 更新各自计划前，不得提交会固化旧主键口径的 Flyway 迁移。未在本次决议中的 B/C 待确认项，按对应 Spec 开工前继续评审，不阻塞阶段 0 文档验收。

## 2. 验收决议

### D-01 统一的用户与业务主键（解决 B/C 冲突）

以设计 v1.3 的 ULID 原则为准，统一如下：

- 所有持久化业务对象（包括 `user`、`guide`、`homework`、`submission`、`task`、`document`、各版本 / 对象表、`export_record` 等）的主键统一为 `id char(26)` ULID；关联外键也使用同类型 `char(26)`。
- `user.username` 是唯一的登录账号（`varchar(64)`，比较时去除首尾空白），但**不再是主键**；`user.id` 是 ULID。
- `user.display_name` 可空（`varchar(64) null`）；展示名称缺省时回退到 `username`。
- `guide.id`、`homework.id`、`submission.id` 等不再使用 `BIGINT AUTO_INCREMENT`；C 的阶段 0 计划第 3 节在阶段 1 写迁移前须按本决议修订并为其余教学引用同步 ULID 外键。
- B 已按 ULID 设计的表保持；`task.guide_id`、`task_member.user_id` 等引用统一为 ULID。
- HTTP 契约的 `AuthUser` 对外字段为：`id`（用户 ULID）、`username`（登录账号）、`displayName`（可空）、`accountType`、`permissions`。注册、登录请求仍使用 `username` + `password`；前端账号区显示 `displayName || username`，不把 ULID 直接当界面名称展示。前端 mock、类型和测试同步调整。
- 本决议落在 `contracts/openapi.yaml`、`architecture.md` 和前端模板中；C 计划与 B 计划以验收注记指向本文件。设计 v1.3 的 `user` 表摘要（`id/system_role/teaching_tags`）及 C 的旧草案字段属于后续同步项，以本决议和最终 Spec/契约实现为准。

### D-02 `GET /users/assignable` 的归属与契约

- **归属：C 的 `user` 模块实现**（返回用户候选与专家资格），B 的 `task` 模块通过 C 的应用服务或同一 OpenAPI 契约消费，不直接查询 `user` 表。
- 仅已登录的普通用户可调用；系统管理员、未登录分别返回 `403` / `401`。
- 返回可分配的普通用户并排除管理员；每项至少包含 `id`、`username`、`displayName`、`expertEligible`（是否具备 `expert` 权限位）。不返回密码、权限位以外的敏感字段。
- 支持 `q`（按登录账号或显示名称包含匹配）与统一分页 `page` / `pageSize`；无匹配返回 `items: []` 的 `200`。
- 已补充到 [`contracts/openapi.yaml`](../contracts/openapi.yaml)，B 计划第 7 节第 9 条关闭；该接口的实现仍属后续 Spec 004，不在本次写业务代码。

### D-03 `requestId` 的范围、位置与幂等语义

本决议按 `architecture.md` 与现有 Spec 的窄口径处理，不采用“所有写操作都强制”：**不对所有写操作要求 `requestId`**。

以下操作必须携带 `requestId`（JSON 请求体字段，不是 header；字符串，1–128 字符，建议客户端生成 UUID 或 ULID）：

1. `POST /annotations/{taskId}/{docId}/{stage}/submit`（006 提交，三阶段通用）
2. `POST /adjudications/start`（010 开始裁定）
3. `POST /adjudications/{id}/confirm`（010 确认采纳）
4. `POST /tasks/{taskId}/exports`（012 发起导出）
5. `POST /homework/{id}/submissions`（015 学生提交作业）

- 同一已认证用户对同一操作在 **5 分钟窗口**内重复使用同一 `requestId`，服务端只执行一次，并返回首次成功对应的业务结果；并发重放只能有一个执行成功。仅成功结果进入幂等记录；实现可在 `common` 中使用数据库幂等表（建议 `idempotency_record`，键至少包含用户、操作、`requestId` 和过期时间）或等价的事务方案。
- 注册 / 登录 / 退出、创建任务、保存草稿（`PUT` 覆盖语义）、打回 / 取消 / 移交、指南发布、权限位更新、图示上传等**不要求** `requestId`；它们依靠唯一约束、状态机、事务或覆盖语义处理重复请求。若之后要将某个操作纳入，先修订对应 Spec / `architecture.md` 和契约。
- 已同步到 `architecture.md`、`specs/README.md` 与 OpenAPI 的 `RequestId` 组件说明；B 计划第 7 节第 12 条关闭。

### D-04 图示上传接口（012）

- 归属：A 的前端用 X6 渲染并导出图片，B 的 `export` 模块负责接收、暂存、校验和打包；服务端不重绘图形。A 维护契约。
- 新增 `POST /tasks/{taskId}/exports/diagram-assets`（`multipart/form-data`）：
  - 仅任务参与者在任务已完成时调用；未认证 `401`、非参与者或管理员 `403`、任务不存在 `404`、未完成 `409 TASK_NOT_COMPLETED`；其余非法输入 `422 VALIDATION_FAILED`。
  - 字段：`format`（`PNG` / `JPG` / `SVG`）与 `files`（1 张或该文书全部分图的图片文件数组）；`PNG` 为 `image/png`，`JPG` 为 `image/jpeg`，`SVG` 为 `image/svg+xml`。JPG 由前端把渲染结果转成 JPEG 后上传，服务端不做图形重绘。
  - 成功 `201` 返回 `uploadId`（ULID）、`taskId`、`format`、`assets`（每项含 `assetId`、`fileName`、`mimeType`、`byteSize`）及 `expiresAt`。
  - 上传产物 **30 分钟**内有效，只能被同一任务、同一格式、同一参与者用于创建一次图片导出；创建导出时消费，重复创建导出按 `requestId` 幂等，过期资产由服务端清理。
- 图片格式（`PNG`/`JPG`/`SVG`）的 `POST /tasks/{taskId}/exports` 必须携带同任务、同格式、未过期且未使用的 `diagramUploadId`（由上传接口返回）；数据格式（`XLSX`/`JSON`）仍由服务端按最终裁定快照生成，不要求上传。
- 已补充到 `contracts/openapi.yaml`，并更新 `specs/export/012-result-view-and-export.md`（BR-11、AC-12 与 contract 影响）。该接口为契约与规范补充，实际实现仍按 012 的 TDD 流程进行。

### D-05 页面接线与提交归属

- **A**：设计系统、公共壳、001（已交付）、006–011 工作台前端、013 图示前端、`contracts/openapi.yaml` 与前端类型生成、整体集成；为 B 的 004/005/012 提供 UI 模板。
- **B**：后端 task / annotation / adjudication / export；并负责 **004 / 005 / 012 的页面功能接线**（使用 A 的模板与公共壳，不改设计 token）。A 已确认 B 承接这部分额外工作。
- **C**：后端 auth / user / guide / teaching；并负责 **002 / 003 / 014–016 的页面接线**（使用 A 的模板与公共壳）。
- B 的 004/005/012 UI 模板尚未交付，B 可先推进接口、迁移草案与 TDD，不得在模板缺失时自建另一套样式；A 后续按阶段交付模板。
- B 计划第 7 节第 16 条关闭；C 的阶段 1 页面接线范围与新归属一致。

### D-06 未纳入本次决议的遗留

以下 B/C 自己的待确认项不在本次专门澄清范围内，留到对应 Spec 开工前按团队评审确认，不阻塞阶段 0 文档验收：

- 权限位存储（逗号分隔字符串 vs `user_permission` 关联表）、C 的 `guide.tags_json` 结构、教学作业/提交 JSON Schema、正确率精度、JWT 细节、文档引用边界；
- B 计划中的阶段行初始化、快照承载与 `source_draft_id`、裁定唯一性实现、批注 / 专家待办、草稿清理、错误码补齐等；
- 设计 v1.3 附录 A 与其他历史表述（如“所有写操作 requestId”与“取消→待裁定”）的同步修订。以本验收记录、最终 Spec 与契约作为当前工作口径。

## 3. 验收证据与后续

- [x] A 的 Spec 001 UI 已合并；[x] C 的阶段 0 PR #4 已合并；[x] B 的阶段 0 PR #5 已合并；
- [x] 本次验收分支复跑：后端 `mvn test` exit 0；前端 `pnpm test` 5 个测试文件 29 条通过；`pnpm build` exit 0（见本次开发日志）；
- [x] 主键、`GET /users/assignable`、`requestId`、图示上传的契约与规范已在本分支更新；前端用户模型与 mock 同步；
- [x] `CLAUDE.md` 已补充“开发前先读最近日志、确认工作区状态（git status）”的开工要求（本地 Prettier 表格格式调整一并提交）；
- [ ] C 按 D-01/D-02 修订其阶段 0 计划与后续迁移；B 按验收注记更新阶段 0 计划状态；下一阶段各自按 Spec 流程开展。

> 备注：设计 v1.3 与需求 v1.1 原文档在 `requirements/`（未纳入 Git）；其与本记录不一致处由维护者在文档中同步，仓库内的 `architecture.md`、Spec、契约与本记录为当前执行口径。

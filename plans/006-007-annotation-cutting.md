# 006/007 标注草稿、提交与切割工作台后端开发计划

- 日期：2026-12-31
- 负责人 / Agent：B / DeepSeek Harness
- 分支：`feat/006-007-annotation-cutting`（基于 004/005 堆叠分支）
- 关联 Spec / AC：
  - [specs/annotation/006-annotation-draft-and-submission.md](../specs/annotation/006-annotation-draft-and-submission.md) / AC-01–AC-13
  - [specs/annotation/007-cutting-workbench.md](../specs/annotation/007-cutting-workbench.md) / AC-01–AC-10
- 说明：006 是三阶段通用规则，007 是切割阶段规则；本轮按阶段 1 的 B 任务实现切割阶段，阶段 1 尚不包含 008/009 的要素或关系校验。两个 Spec 当前仍为草案，提交前需团队确认。

## 范围

- 新增通用标注 operation：读取本人状态 `GET /annotations/{taskId}/{docId}/{stage}/mine`、保存草稿 `PUT .../draft`、提交 `POST .../submit`。阶段 1 当前只接受 `stage=cutting`；`element` / `relation` 将在 008/009 扩展。
- 草稿按（任务、文书、阶段、作者）隔离，覆盖保存、不产生版本；草稿可以不完整，但切割区间必须合法。
- 提交追加 `cutting_version` / `cutting_unit`，更新 `annotation_slot`；同一用户可重复提交，旧版本保留；所有标注员都有当前版本后阶段由 `annotating` 推进到 `pending_adjudication`。
- 切割无损校验：单元按数组顺序首尾相接、恰好覆盖裁判理由范围；丢失/重叠/遗漏/越界/空单元/错序返回 422，并在消息中带单元序号和偏移。
- `requestId` 仅提交必填，5 分钟内按（用户、资源、operation、requestId）幂等；重放返回首次成功结果。
- 阶段锁定（裁定中）时草稿保存/提交返回 409 `STAGE_LOCKED`；阶段不匹配或已结束返回 409 `STAGE_MISMATCH`。
- 不提供任务内容/他人版本查看、裁定、打回、取消或专家移交 operation；这些属于 010/011。

## 数据迁移

- 新增 `V5__annotation_cutting_submission.sql`：`annotation_draft`、`annotation_slot`、`cutting_version`、`cutting_unit`、`request_idempotency`。
- `cutting_unit` 的 `start` / `end` 为 MySQL 关键字，SQL 与实体映射使用反引号。
- 不新增 `annotation_version`；待 008/009 引入。

## 模块边界

- annotation 模块不直接访问 task 的 Repository；通过 task 模块的 `TaskStageGateway` 校验标注员、取得当前阶段/文书范围，并在提交事务内锁定阶段行与推进状态。
- annotation 模块自己拥有草稿、slot、切割版本与幂等记录 Repository；`TaskStageGateway` 不反向依赖 annotation。

## 验证计划与结果

- 领域：`CuttingValidatorTest`（完整提交、缺口、重叠、越界、空单元、空草稿等）。
- 服务：`AnnotationServiceTest`（首次空状态、锁定只读、草稿隔离、未知字段、权限、提交版本、部分/全部提交、锁定 409、无损 422、幂等重放）。
- 权限/阶段网关：`TaskStageGatewayTest`（非标注员 403、任务不存在 404、非当前阶段 409、跨任务文书 404）。
- API：`AnnotationControllerTest`；请求 JSON 未知字段捕获测试。
- 阶段门禁：后端 `mvn test`、前端类型已重新生成并验证。

## 步骤

- [x] 契约与前端类型
- [x] V5 迁移
- [x] 领域校验与任务阶段网关
- [x] 应用服务/Controller 与测试
- [ ] Spec 状态确认、PR 评审
- [ ] 008/009 阶段扩展、MySQL/并发集成测试

## 实施结果（2026-12-31）

- 后端：120 tests，0 failures，0 errors（本轮新增 29 条 006/007 用例）。
- 前端：契约类型已重新生成；11 files / 48 tests 通过；`vue-tsc --noEmit` 与 `vite build` 通过。
- 已实现：V5 迁移、`AnnotationService`/`AnnotationController`、切割领域校验、`TaskStageGateway`、请求未知字段捕获、requestId 幂等记录与阶段行锁。
- 未覆盖/限制：只实现 cutting；element/relation 与 008/009 一起扩展；打回/取消/专家移交依赖 011；前端工作台与本地兜底由 A 负责；MySQL 持久化、真实并发、安全过滤集成未执行；Spec 006/007 仍为草案，需团队确认。

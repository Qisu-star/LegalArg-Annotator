# 2026-12-26 · 阶段 1 A 侧 UI 交付计划

- 负责人 / Agent：A / DeepSeek Harness
- 分支：`feat/stage1-ui-templates`
- 对应阶段：阶段 1（平台基础与任务后端并行 / M1）的 A 侧 UI 工作；同时补齐阶段 0 第一批 UI 中尚未交付的 002/003/004/005 模板。
- 依据：[开发工作文档](../requirements/LegalArg-Annotator开发工作文档.docx) 阶段 1 A 职责；[001](../specs/platform/001-account-auth-and-navigation.md)–[004](../specs/tasks/004-task-creation.md) 已确认（用户 2026-12-26 确认）；[005](../specs/tasks/005-my-tasks-and-task-management.md)、[006](../specs/annotation/006-annotation-draft-and-submission.md)、[007](../specs/annotation/007-cutting-workbench.md) 仍按草案设计准备。

## 目标与边界

- **已有并保持**：001 登录/注册/导航/公共壳（mock 认证模板），与 C 的真实认证后端联调待后端实现。
- **本次交付 UI 模板（mock 数据）**：
  - 002 用户管理：管理员用户列表、权限位编辑（学生 / 教师 / 专家互斥）、加载/成功/空/错误状态；
  - 003 指南管理：登录用户指南列表与详情、管理员导入/发布预览；
  - 004 创建任务：五步向导（选指南 → 导入文书 → 提取并确认裁判理由 → 分配人员 → 确认创建），含逐步校验与提交中状态；
  - 005 我的任务 / 管理员任务管理：我的角色、细分状态、入口置灰原因、筛选、空态；管理员只看任务元数据与导出记录摘要，无删除/内容入口。
- **006/007 工作台准备**：设计说明（布局、组件边界、状态与后续对齐点）+ 可复用的原文标注单元渲染组件及测试；不提前实现 006/007 的完整工作台业务逻辑。
- **不在本次范围**：真实后端 API 接线（B 负责 004/005 页面功能接线、C 负责 002/003/014–016 页面接线）；006–011 正式工作台；013 图示；014–016 教学页面；后端业务与迁移。
- 模板数据全部为合成 mock 数据，`frontend/src/mocks/workspace.ts` 是可替换的边界；B/C 接线时保持 UI 结构/样式与测试可复用。
- 001–004 状态按用户确认更新为“已确认”；不改变未确认 Spec 的状态，也不宣称产品验收。

## 交付步骤

- [x] 确认并记录 001–004 已确认状态；更新规划/日志入口
- [x] 建立合成 mock 数据与类型（用户/指南/任务/人员候选/提取）
- [x] 实现 002 用户管理 UI 模板与交互测试
- [x] 实现 003 指南管理 UI 模板与交互测试
- [x] 实现 004 五步创建任务 UI 模板与交互测试
- [x] 实现 005 我的任务 + 管理员任务管理 UI 模板与交互测试
- [x] 006/007 工作台 UI 设计说明与 `AnnotatedText` 组件准备、测试
- [x] 接入路由与公共样式；确认现有 001 AppShell/路由测试不回归
- [x] 运行 `pnpm test`、`pnpm build`；截图/走查关键页面
- [x] 补开发日志（含对 B/C 的阶段 0 提醒）、提交并推送 PR

## 测试计划

- 现有 001 套件保持通过（29 条基线）。
- 新增：`AnnotatedText` 渲染/选择/偏移；用户管理权限位互斥与管理员不可编辑；指南详情/导入校验；创建任务逐步骤必填校验与成功摘要；我的任务筛选/置灰原因/管理员任务管理不显示删除或内容入口。
- 空/加载/错误状态通过 mock API 的 reject/空数组覆盖；不依赖真实网络或后端。
- `pnpm build` 验证 vue-tsc 类型；OpenAPI 不在本次新增 operation（B/C 接线时先补对应契约，见阶段 0 验收记录）。

## 风险与依赖

- 004/005 的真实字段与响应由 B 的契约/接线确认，002/003 由 C 的契约/接线确认；模板字段如与后端最终契约不同，由接线方在保持视觉/交互结构的前提下适配。
- 其余 B/C 阶段 0 待确认项（权限位存储、标签 JSON 等）不在本次 UI 模板内固化；使用 mock 占位。
- 主分支此前已合并阶段 0 验收（PR #6）；本分支基于 `origin/main` `1867cc4`。

## 结果（2026-12-26）

- 已确认 001–004 的 Spec 状态更新为“已确认（2026-12-26，用户确认）”；实际功能验收仍待各自实现与证据。
- 交付：`frontend/src/views/{UserManagement,GuideManagement,TaskCreation,MyTasks,TaskManagement}View.vue`；共享 `PageState.vue`；合成数据边界 `frontend/src/mocks/workspace.ts`；样式 `frontend/src/styles/stage1.css`；路由 `/users`、`/guides`、`/tasks/new`、`/my-tasks`、`/tasks` 接入；`WorkspacePlaceholder` 只保留给 `/homework`（014–016 后续）。
- 006/007 准备：`AnnotatedText.vue`（原文偏移/单元选择/只读/无效单元安全处理）与 3 条组件测试；设计说明 `design/phase1-workbench/README.md`。完整工作台仍属阶段 2。
- 验证：`pnpm run test` 11 个测试文件、44 条通过（含 001 基线 29 条和新增 15 条）；`pnpm run build` exit 0；后端无改动。无头 Edge 检查 `/my-tasks`、`/tasks/new`（步骤 1/2）、`/tasks`、`/users`（含权限编辑）/`/guides` 1440px 截图。
- 依赖：002/003 页面接线由 C 根据本模板接入，004/005 页面接线由 B 接入；模板当前使用 `workspaceMock`，未调用真实 HTTP，不新增 002–005 OpenAPI operation（接线方按契约先行补充）；012 模板未在本次范围。
- 提醒：B/C 阶段 0 的验收注记仍有效——C 写迁移前必须把用户/指南/教学主键改为 ULID、`username` 仅作唯一登录账号并实现 `GET /users/assignable`；B 按验收记录更新阶段 0 计划状态。001–004 已由用户确认，但 Spec 001–004 的功能验收尚未完成。

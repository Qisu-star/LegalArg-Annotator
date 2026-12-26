# 2026-12-26 23:10 — [阶段1/002–007] A 侧阶段 1 UI 模板与 006/007 组件准备

- 填写人：A / DeepSeek Harness
- 分支 / 提交：feat/stage1-ui-templates / 本次提交（feat(ui): 交付阶段1 工作区 UI 模板并准备切割工作台组件）
- 关联 Spec / AC：001–004 已由用户确认（2026-12-26）；005/006/007 仍为草案。本次交付 002/003/004/005 的 UI 模板与 006/007 的前置组件准备，不宣称产品 AC 验收。
- 完成内容：
  - 将 Spec 001–004 的头部与 `specs/README.md` 状态表更新为“已确认（2026-12-26，用户确认）”；未改变验收映射（仍待实现/证据）。
  - 新增 `frontend/src/mocks/workspace.ts` 作为合成数据与异步边界（用户、指南、人员候选、提取、任务创建等）；全部数据为合成 mock，B/C 接线时替换为真实 API/DTO。
  - 002 用户管理模板：`UserManagementView.vue`，管理员用户列表、权限位标签、学生与教师/专家互斥编辑、保存进行中/反馈、管理员不可编辑、加载/空/错误状态。
  - 003 指南模板：`GuideManagementView.vue`，登录用户列表/详情/全文/标签体系、已使用只读、无下载/编辑/删除入口；管理员导入表单、标签提取、发布与校验。
  - 004 创建任务模板：`TaskCreationView.vue`，五步向导（选择指南与任务名 → 导入文书 → 提取并确认裁判理由及范围 → 分配标注员 2 名/裁定者 1 名/可选专家 → 确认创建），逐步校验、手工调整范围、提示裁定者兼标注员、提交中/成功状态。
  - 005 任务模板：`MyTasksView.vue`（角色/阶段/入口置灰原因/筛选/空错态/创建入口）与 `TaskManagementView.vue`（管理员仅元数据与导出记录摘要、筛选、分页；无删除、内容或结果导出入口）。
  - 006/007 准备：`AnnotatedText.vue`（按 UTF-16 偏移渲染切割单元、选中、只读、无效单元安全处理）及测试；设计说明 `design/phase1-workbench/README.md`。
  - 路由接入 `/users`、`/guides`、`/tasks/new`、`/my-tasks`、`/tasks`；`/homework` 仍为 014–016 占位。新增公共样式 `stage1.css` 与 `PageState.vue`；001 的 AppShell/路由测试保持通过。
  - 更新计划 `plans/2026-12-26-stage1-ui-delivery.md` 与 `design/README.md` 入口。
- 验证：`pnpm run test` 11 个测试文件、44 条通过（001 基线 29 + 新增 15 条：AnnotatedText 3、UserManagement 3、GuideManagement 2、TaskCreation 3、MyTasks 2、TaskManagement 2）；`pnpm run build` exit 0；后端 `mvn test` exit 0（无后端改动）。无头 Edge 检查 1440px：`/my-tasks`、`/tasks/new`（步骤 1、2）、`/tasks`、`/users`（含权限编辑面板）、`/guides`；截图在 `.spike/stage1-shots/`（不入 Git）。
- 对 B/C 的提醒（另一层留痕）：阶段 0 验收决议仍有效，C 在阶段 1 写任何 Flyway 迁移前必须按 D-01 将 `user`/`guide`/`homework`/`submission` 等改为 `char(26)` ULID、`username` 仅作唯一登录账号，并按 D-02 实现 `GET /users/assignable`；B 需按验收注记更新阶段 0 计划状态，并优先补 004–007 的 OpenAPI 契约草案。001–004 已确认不等于功能已验收，真实认证后端与各自的 API/组件/验收证据仍待提交。
- 遗留 / 下一步：B 在 A 的 004/005 模板上完成页面功能接线；C 在 A 的 002/003 模板上完成页面功能接线并接受 A 的设计一致性复核；001 的真实认证联调待 C 后端；006/007 正式工作台、013 与 012 模板仍属后续阶段；`workspace.ts` 的模板数据不进入真实接口。

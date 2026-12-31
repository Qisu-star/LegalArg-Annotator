# 2026-12-31 14:00 — [005] 我的任务与管理员任务管理

- 填写人：B / DeepSeek Harness
- 分支 / 提交：`feat/005-my-tasks`（基于 004 分支）/ 待建 PR
- 关联 Spec / AC：specs/tasks/005-my-tasks-and-task-management.md / AC-01–AC-09
- 完成内容：
  - `contracts/openapi.yaml` 新增 `GET /tasks/mine`、`GET /tasks`（管理员）及 MyTask/ManagedTask/ExportBrief Schema；重新生成前端类型。
  - 新增 `TaskQueryService`、`TaskQueryController` 和列表 DTO；按成员关系裁剪普通用户任务，管理员列表只返回元数据；支持任务名称筛选、分页和稳定排序。
  - 查询服务按角色与阶段推导入口可用性；当前用户角色、参与人、阶段摘要和入口原因由服务端给出。
  - `MyTasksView` 从 mock 切换到真实 API，改为服务端筛选/分页并补分页条；`TaskManagementView` 改为服务端筛选/分页。
  - 更新 005 计划、验证映射与验收记录。
- 验证：
  - 后端 `mvn test`：91 tests，0 failures，0 errors（新增 11 条 005 用例）。
  - 前端 `vitest run`：11 files / 48 tests 通过；`vue-tsc --noEmit` 与 `vite build` 通过。
  - 未连接 MySQL：数据库查询/排序、HTTP 安全过滤集成未执行；人工验收未执行。
- 遗留 / 下一步：
  - Spec 005 当前仍为草案，合并前需团队确认；004 尚未合并，本分支为堆叠分支。
  - 任务“已完成”推进依赖 010；打回批注与专家移交依赖 011；管理员导出摘要依赖 012（当前返回空数组）。
  - A 的模板中部分提示（如“第 2 份文书待提交”）尚未由当前阶段数据完全复现；后续 006–011 联调时补充。

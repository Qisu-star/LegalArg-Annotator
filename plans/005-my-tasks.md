# 005 我的任务与管理员任务管理开发计划

- 日期：2026-12-31
- 负责人 / Agent：B / DeepSeek Harness
- 分支：`feat/005-my-tasks`（基于 004 分支；004 合并前为堆叠分支）
- 关联 Spec / AC：[specs/tasks/005-my-tasks-and-task-management.md](../specs/tasks/005-my-tasks-and-task-management.md) / AC-01–AC-09
- 依赖：004 的 task/task_member/document_stage；C 的 UserQueryService；A 的 MyTasksView/TaskManagementView 模板
- 说明：Spec 005 当前仍为“草案”。本轮按用户“把阶段 1 做完”的直接要求先实现并给出验证证据，提交前需团队确认 Spec 状态。

## 范围

- 新增两个列表接口：`GET /tasks/mine`（普通用户本人参与的任务）与 `GET /tasks`（系统管理员全部任务元数据）。不新增删除、任务人员调整、文书增删或指南更换接口。
- 两个接口都支持任务名称子串筛选、分页、稳定排序（创建时间倒序、同时间按任务 ID 倒序），并固定返回 `items/total/page/pageSize`。
- 普通用户列表项返回任务名、创建者、参与人员、我的角色、任务状态、阶段摘要、更新时间和角色/阶段驱动的入口；管理员列表项返回任务名、创建者、标注员、裁定者、专家、状态、创建时间和导出摘要，不返回任何文书/标注/裁定内容或下载地址。
- 将 A 的 `MyTasksView` 与 `TaskManagementView` 从 mock 切换到真实 API；客户端筛选改为服务端筛选，管理页改为服务端分页；给“我的任务”补分页。
- 更新契约、前端类型、自动化测试、Spec 验证映射与开发日志。

## 关键设计

- 005 不新增迁移；复用 004 的表和字段。
- 任务整体状态先以 `task.status` 为准；005 不暗中修改状态。阶段摘要由 `document_stage` 的 `stage + stage_status` 推导（切割/要素/关系；标注中/待裁定/裁定中）。后续 010 负责将任务推进为 `completed`。
- 入口可用性由当前用户角色与阶段状态推导：
  - 标注员：存在标注中/待裁定的阶段时可进入标注；阶段处于裁定中时置灰说明。
  - 裁定者：存在待裁定/裁定中的阶段时可进入裁定；尚未到待裁定时置灰说明。
  - 结果：任务完成后可用；导出入口仅在任务完成后出现。
  - 专家仅在裁定移交后可操作（011 依赖）；本轮先返回置灰说明。
  - 打回批注依赖 011 的裁定记录；本轮不伪造“已打回”状态，相关入口/文案留待 011 联调。
- 管理员导出/冻结摘要：012 的导出记录尚未实现，本轮返回空数组；字段与页面位置保留，待 012 接入。
- 不新增 `DELETE /tasks/{id}` 等接口；不提供内容查看。

## 契约与代码

- `contracts/openapi.yaml`：为 `/tasks` 增加 `get`；新增 `/tasks/mine` 的 `get`；新增 `MyTaskPage`/`MyTaskItem`/`MyTaskAction`、`ManagedTaskPage`/`ManagedTaskItem`、`ExportBrief` 等 Schema。字段命名尽量复用 A 模板的字段，减少页面改造。
- 后端：新增 `TaskQueryService`、DTO，扩展 `TaskController`；复用 `TaskRepository`、`TaskMemberRepository`、`DocumentStageRepository` 与 C 的 `UserQueryService`。
- 前端：新增 `api/tasks.ts` 的查询函数与类型；更新两个视图；更新 API 类型文件。
- 测试：`TaskQueryServiceTest`、扩展现有 `TaskControllerTest`、更新两个 Vue 视图 spec。

## 验收与验证

- AC-01/02：参与集合裁剪、管理员/普通用户/匿名权限。
- AC-03：管理员元数据字段齐全且不包含内容字段。
- AC-04：无删除入口，接口层面不存在。
- AC-05：角色、阶段、入口可用性/原因。
- AC-06：依赖 010 将任务标记为完成；本轮不单独伪造完成推进。
- AC-07：筛选、分页、空结果、错误、加载四态。
- AC-08：沿用 A 的导航与路由权限；列表标签/键盘操作。
- AC-09：无任务人员/文书/指南修改接口。

## 步骤

- [x] 契约与前端类型
- [x] 后端 DTO/查询服务/控制器与单元测试
- [x] 两个页面接线与页面测试
- [x] 后端/前端测试、类型检查与构建
- [ ] Spec 状态确认（仍为草案）与 PR 评审
- [ ] Spec 验证映射、日志与交接包

## 实施结果（2026-12-31）

- 后端：91 tests，0 failures，0 errors（新增 11 条 005 用例）。
- 前端：11 files / 48 tests 全部通过；`vue-tsc --noEmit` 与 `vite build` 通过。
- 契约：新增 `GET /tasks/mine`、`GET /tasks` 与 MyTask/ManagedTask/ExportBrief Schema；生成前端类型。
- 页面：`MyTasksView` 改为服务端筛选/分页并补入分页条；`TaskManagementView` 改为服务端筛选/分页并保留元数据表格。
- 已知限制：任务“已完成”状态依赖 010 推进；001/011/012 未实现前，打回批注、专家移交与导出记录摘要无法端到端验证；管理员导出列表当前返回空数组。Spec 005 仍为草案，合并前需团队确认。

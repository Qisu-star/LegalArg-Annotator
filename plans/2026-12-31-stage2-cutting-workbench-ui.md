# 阶段 2 A 侧：006/007 切割工作台 UI 交付计划

- 日期：2026-12-31
- 负责人：A / DeepSeek Harness
- 分支：`feat/006-007-cutting-workbench-ui`（基于 `main` 的 `3de40aa`；已 cherry-pick 凭证保护提交 `36e6ce4`）
- 关联 Spec：006（AC-01/02/04–07/10–13 的 UI 与集成部分）、007（AC-01–07/09/10）
- 前置结论：阶段 1 / M1 已通过。PR #10 合并快照未包含随后推送的凭证保护 `7cb27a1`，因此单独创建 PR #11（`fix/default-credential-guard`），并在本分支 cherry-pick 为 `36e6ce4` 后再做真实联调。

## 目标与范围

- 交付 006/007 切割工作台 UI：加载/成功/首次进入/错误四态、预切边界、合并/拆分、撤销/重做、清空/重置、完整性校验、语义提示、显式保存、5 秒/失焦自动保存、本地兜底与恢复、提交/重复提交、锁定只读。
- 打通“我的任务 → 切割工作台”的真实入口：`MyTaskAction` 增加可选 `stage`/`docId`，契约、后端 DTO/断言、OpenAPI 生成类型与前端入口同步。
- 非目标：008/009 要素/关系工作台、010/011 裁定与打回/锁定推进、012 导出、013 图示及完整键盘/读屏人工走查。

## 变更清单

- 契约/后端桥接：
  - `contracts/openapi.yaml` 的 `MyTaskAction` 增加可选 nullable `stage`、`docId`；重新生成 `frontend/src/api/schema.d.ts`。
  - `MyTaskAction` 保留兼容的 4 参构造；`TaskQueryService` 为可用的 annotate/adjudicate 入口回填目标阶段与文书，其余入口为空；同步 `TaskQueryServiceTest`、`TaskQueryControllerTest`。
- 前端：
  - `domain/cutting.ts`：候选边界（句号/分号一级、逗号二级、顿号与双引号内部不切）、一级预切、相邻合并、候选边界拆分、无损校验、语义提示。
  - `api/annotations.ts`：工作台读取 `mine`、保存草稿、提交三个接口及统一错误转换。
  - `components/CuttingCanvas.vue`：按单元/候选边界分片渲染，单元可选、边界可拆、问题区间高亮。
  - `views/CuttingWorkbenchView.vue`：三栏工作台；历史栈上限 50；草稿恢复与本机兜底；提交 requestId 防重；锁定/只读；离开页面前保存。
  - `router/index.ts` 增加 `/my-tasks/:taskId/cutting/:docId`；`MyTasksView.vue` 点击可用切割 annotate 入口进入。
  - `styles/cutting-workbench.css`：三栏布局与 1120/800 响应式，1440/1280 检查无横向溢出。
- 测试：`cutting.spec.ts`、`CuttingWorkbenchView.spec.ts`、`MyTasksView.spec.ts`、`router.spec.ts` 及后端任务查询测试。
- 文档：Spec 006/007 验证映射与验收记录、`specs/README.md`、本计划与开发日志、README 当前范围。

## TDD / 验证计划与结果

- 后端：`mvn test`（JDK 25.0.2，release 17；`-DargLine="-Djdk.attach.allowAttachSelf=true -Dnet.bytebuddy.experimental=true"`）→ **127 tests，0 failures，0 errors**。
- 前端：`pnpm test` → **13 test files / 65 tests 通过**；`pnpm build`（默认 mock 模式）→ **exit 0**。
- 前端自动化覆盖：候选边界/预切/合并/拆分/无损校验/语义提示；我的任务入口跳转与路由解析；工作台首次预切、合并/撤销/重做/拆分、5 秒自动保存、失焦立即保存、显式保存失败本地兜底与重开恢复、加载态、错误+重试、锁定只读、提交 requestId、较旧草稿不覆盖当前有效版本、较新草稿优先恢复。
- 真实联调环境：`.spike` 独立临时 MySQL 8.0.46（3307）→ 当前带凭证保护的后端（8080）→ API 模式前端（`VITE_AUTH_ADAPTER=api`，`vite preview` 5173）→ 无头 Edge + CDP 真实鼠标事件。使用合成用户/指南/任务夹具；管理员旧默认密码 `LegalArg2026` 被拒绝。

### 真实联调结果

1. 标注员从 `/my-tasks` 的“进入切割标注”进入 `/my-tasks/{taskId}/cutting/{docId}`；初始 3 个一级预切单元，无损覆盖 100%。
2. 选择首单元合并下一单元：3→2 单元且校验通过；显式保存草稿，服务端草稿与 2 单元一致，浏览器无本地兜底残留；返回“我的任务”再进入，恢复 2 单元草稿，不出现首次进入提示。
3. 在合并单元的二级逗号边界拆分：2→3 单元，校验通过并出现“单元 1 以逗号结尾”软提示，提交按钮仍可用；撤销/重做恢复单元数；清空后单元为 0、校验失败、提交禁用；重置为预切恢复初始 3 单元。
4. 首次提交 2 单元合法结果生成新版本，阶段仍为“标注中”（另一名标注员尚未提交）；UI 显示“提交成功”。
5. 通过真实 HTTP 让第二名标注员提交相同合法单元后，阶段变为 `pending_adjudication`；标注员重新进入工作台显示“待裁定 · 仍可修改提交”和当前有效版本 2 单元，仍可编辑提交。
6. 标注员在待裁定阶段再次拆分为 3 单元并提交：`currentVersion.id` 变化、阶段保持待裁定、UI 单元与当前有效版本一致，无本地兜底残留。1440×1000 与 1280×900 视口均无横向溢出。
7. 首轮真实联调发现：提交后服务端仍保留较早草稿，重新进入因草稿优先而显示旧单元而不是当前有效版本。已在前端加载逻辑按 `draft.updatedAt` 与 `currentVersion.submittedAt` 判定新旧，仅有更新的草稿时优先草稿，并补两条回归测试；第二次完整真实链路通过。

## 结果与遗留

- 结果：阶段 2 A 侧 006/007 切割工作台 UI、入口桥接、测试与文档完成；前后端门禁与真实浏览器链路通过。
- 遗留：真实“裁定中”锁定的阶段推进依赖 010/011，本次仅组件测试只读响应、后端自动化覆盖 409；打回重开（006 AC-08）依赖 011；真实浏览器断网/本地恢复未做故障注入，由组件测试覆盖；完整键盘/读屏人工走查、008–017 功能与图示 UI 设计仍属后续范围。
- PR：凭证保护补合 PR #11 已合并；阶段 2 分支已同步最新 `main`，阶段 2 UI 提交见 PR #12（待评审合并）。

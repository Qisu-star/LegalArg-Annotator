# 阶段 2 A/B 联调检查：待裁定入口反馈与联调结论

- 日期：2026-12-31
- 负责人：A / DeepSeek Harness
- 分支：`fix/stage2-adjudicate-entry-feedback`（基于最新 `main` `6d5c3f4`）
- 关联 Spec / AC：005 AC-05（我的任务入口与状态）、006/007（切割提交后进入待裁定）；B 的 `plans/2026-12-31-stage2-b-integration.md` §3.2。

## 联调前核对

- 当前远程 `main` 无新的 B 代码 PR；B 的 004–007 实现来自早先已合并 PR #9/#10，阶段 2 的 B 补充是 PR #14 的验收/准备文档；A 的 PR #12/#13 与后续 docs PR #15 已合并。
- 已阅读 B 的阶段 2 计划/验收关闭日志与 Spec 004/005 更新，3.2 列出四项待处理：多文书逐文书阶段信息、待裁定裁定入口无响应、提交后旧草稿后端清理、004 多文书 UI。
- 本轮优先复现与 A 侧直接相关的“待裁定后裁定者点击进入切割裁定无反应”，其余作为团队后续决策项记录。

## 联调发现与修复

- 真实链路（临时 MySQL 3307 + main 后端 8080 + API 模式前端 5173 + 无头 Edge）：
  1. ann1、ann2 通过真实 HTTP 提交合法单单元（覆盖整个裁判理由范围），阶段从 `annotating` 推进到 `pending_adjudication`；
  2. 裁定者 `GET /tasks/mine` 返回 `adjudicate`：`enabled=true`、`stage=cutting`、`docId` 为任务文书，阶段摘要“切割标注 · 待裁定”；
  3. 裁定者真实登录“我的任务”，看到可用的“进入切割裁定”；真实鼠标点击后仍停在 `/my-tasks`，页面无任何提示（`ADJUDICATE-ENTRY-BUG-REPRODUCED`）。
- 修复前原因是 `MyTasksView.handleAction` 只处理可用 `annotate + cutting + docId` 跳转，其他后端标记为可用的动作静默返回。
- 最小修复：保留后端入口可用语义与已有切割标注跳转；构造 `actionNotice`，对当前前端尚未接入工作台的可用入口，点击时在页面上显示明确提示：“‘进入切割裁定’暂未开放：对应工作台将在后续阶段提供。” 每次加载/新的动作会清空提示。覆盖 `adjudicate`、完成后的 `result`/`export` 等暂未实现路由的可用入口。
- 复测：同一真实链路在修复后点击裁定入口，仍停留 `/my-tasks` 且出现上述 `role="status"` 提示（`ADJUDICATE-FEEDBACK-OK`）；未把不存在的 010 裁定路由伪装成可达。
- 回归测试：`MyTasksView.spec.ts` 新增“点击暂未开放工作台的可用入口时给出明确提示，不静默无反应”，覆盖 `adjudicate` 与 `result`。
- 文档：Spec 005 AC-05 验证映射与已知限制同步；未修改后端 `TaskQueryService` 的 `enabled` 语义。

## 其他 B 3.2 事项的核对 / 建议

1. **多文书逐文书阶段信息 / 工作台内切换**：当前 `MyTaskAction` 一次只定位一个目标文书，工作台为单文书视图；属于阶段 2 已知限制，不阻塞单文书最小闭环。建议保留为阶段 3 / 010–011 后的待办，不在本次擅自扩契约。
2. **裁定入口临时行为**：本轮选择“保留可用入口 + 明确暂未开放提示”，符合 B 计划中的可接受方案；待 010 裁定工作台实现后再接入真实路由，届时移除提示逻辑并补联调。
3. **提交后服务端旧草稿清理**：A 前端已按草稿 `updatedAt` 与当前版本 `submittedAt` 比较避免旧草稿覆盖当前有效版本；B 若后续在提交时清理草稿，A 侧兼容逻辑可保留并需补测试。不阻塞阶段 2。
4. **004 多文书 UI**：当前创建页仍为单文书交互，后端 API 支持多文书；属阶段 2 已知限制，建议在阶段 2 验收结论中明确不纳入页面验收范围，后续另行排期。

## 验证结果

- 前端 `pnpm test`：**13 test files / 67 tests 通过**；`pnpm build`（默认 mock 模式）exit 0。
- 后端 `mvn test`（JDK 25 参数同前）：**127 tests，0 failures，0 errors**。
- 真实联调证据（ignored `.spike`，不提交）：修复前 `.spike/stage2-adjudicate-repro.log`（`ADJUDICATE-ENTRY-BUG-REPRODUCED`），修复后 `.spike/stage2-adjudicate-after.log`（`ADJUDICATE-FEEDBACK-OK`），截图 `.spike/stage2-adjudicate-shots/adjudicate-entry-repro-1440.png` 与 `adjudicate-entry-after-fix-1440.png`。

## 结论与下一步

- A 侧直接相关的联调阻塞（待裁定裁定入口静默无反应）已修复并有真实链路与组件回归证据。
- 其余三项（多文书信息/切换、004 多文书 UI、旧草稿后端清理）均为 B 计划中待团队确认的后续项，不阻塞单文书“登录 → 创建任务 → 切割提交”最小闭环；建议写入阶段 2 验收结论的已知限制/后续任务，由 B/团队确认排期。
- 本分支完成评审合并后，A 侧阶段 2 验收支持无新的代码阻塞；010/011 完成后需再次联调裁定/打回入口与锁定流程。

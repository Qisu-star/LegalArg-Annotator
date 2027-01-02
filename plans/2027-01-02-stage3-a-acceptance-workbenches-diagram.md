# 阶段 3 A 侧补齐与最终验收计划（2027-01-02）

## 目标

在 B（008–012 后端/012 结果页）与 C（014–016 教学）提交并合并到 `main` 后完成阶段 3 验收。复核发现合并后门禁通过，但 A 侧 008–011 工作台、011 批注页、013 论证图示尚未交付，012 结果页只有“上传 013 产物”的桥接，008–016 Spec 仍为草案。本任务补齐 A 侧缺口、接通 MyTasks/结果导出，执行真实 MySQL + 浏览器链路，再给出验收结论并更新记录。

## 关联 Spec / AC

- 008（要素工作台）、009（关系工作台）、010（拼装裁定与确认）、011（打回/取消/专家移交/批注）、012（结果查看与导出）、013（论证图示）、014–016（教学，A 终验复核）。
- 契约：0.8.0 → 0.9.0；`AdjudicationPending`/`AdjudicationDetail` 增加 `document`、`elements`（待裁定），`AdjudicationDetail` 增加 `experts`（任务配置专家，空数组=未配置）；`GET /tasks/{taskId}/exports` 纳入 012。

## 范围与不变量

- 新增前端页面：`ElementWorkbenchView.vue`、`RelationWorkbenchView.vue`、`AdjudicationWorkbenchView.vue`、`AdjudicationCommentsView.vue`、`AdjudicationComparePanel.vue`、`ArgumentDiagram.vue` 与 `domain/diagram.ts`、`domain/annotation.ts`、`domain/adjudication.ts`、`api/adjudications.ts`、三份样式文件。
- 修改：`api/annotations.ts` 补 element/relation 包装；`MyTasksView.vue` 入口路由；`router/index.ts` 四条新路由；`TaskResultView.vue` 接入只读图示与自动渲染 PNG/JPG/SVG 上传导出；`main.ts` 引入样式；`TaskResultView` 指南版本前缀去重。
- 后端仅做配合契约的 DTO/Service/控制器测试补充（文书/统一要素/专家列表），不改 B/C 核心业务语义、不改迁移（仍 V1–V9）、不改教学后端。
- 不提交：`.spike` 临时脚本/日志/截图/夹具/Edge profile/临时 MySQL 数据；不新增依赖（复用 `@antv/x6` 2.19.2）。

## 实施步骤

1. 同步 `main`、阅读 B/C 日志与 Spec、跑合并后门禁（后端 220 tests、前端 24 files / 118 tests、build 通过），定位 A 侧缺口（008–011/013 未实现、Spec 草案）。✅
2. 契约 0.9.0 字段与后端 DTO/服务/测试同步，重新生成 `schema.d.ts`。✅
3. 领域层：`domain/annotation.ts`（标签目录复用、要素校验、关系校验/表达式/级联删除/载荷）、`domain/adjudication.ts`（裁定状态恢复、切割边界/要素选项/关系差异拼装、整份采纳、校验与草稿载荷）、`domain/diagram.ts`（图示模型/符号/嵌套/初始布局/布局容错）。✅
4. 013 图示组件（X6 渲染、缩放/平移/只读、toolbar/键盘、空态/错误/文本替代、SVG/PNG/JPG 导出）。✅
5. 008/009 工作台（真实 API、四态、过滤、操作数篮/嵌套/级联删除、撤销重做、草稿/提交、图示透传）。✅
6. 010/011 裁定工作台与批注页（待裁定对比/差异高亮/开始/逐项拼装/整份采纳/保存/确认/打回批注/取消/移交/专家视图、来源映射、状态与错误）。✅
7. MyTasks 路由接线、结果页图示与自动导出、指南版本展示修复、批注页 Pn 目标映射。✅
8. 自动化门禁、真实 MySQL + 后端 + API 模式前端 + 无头 Edge 端到端验收与截图走查。✅
9. 更新 Spec 008–016 验收记录/状态、README、计划与日志；建 PR（含 dsh badge）。✅ PR #24：<https://github.com/Qisu-star/LegalArg-Annotator/pull/24>（CLEAN / MERGEABLE，50 files，+15424/-143）

## 测试计划与结果

- 后端：`mvn -q -Dmaven.repo.local=... -DargLine="-Djdk.attach.allowAttachSelf=true -Dnet.bytebuddy.experimental=true" test` → **220 tests，0 failures，0 errors**（JDK 25）。
- 前端：`pnpm test` → **33 files / 272 tests 通过**；`pnpm typecheck` exit 0；`pnpm build`（默认 mock）exit 0；API 模式构建 exit 0。
- 真实链路：独立临时 MySQL 8.0.46（3307，`.spike/mysql-stage3a-data`）+ 后端 8080（Flyway V1–V9 成功）+ `VITE_AUTH_ADAPTER=api` 前端 5173 + 无头 Edge（1440/1280）。
  - `.spike/stage3a-fixture.mjs`：真实 HTTP 注册 ann1/ann2/adj/expert/owner、授予 expert、发布 v1.2 指南（声明全部一级标签与关系类型）、owner 创建含一名专家的任务、两名标注员提交切割（3 单元 vs 2 单元，F1 85.7%），进入待裁定。
  - `.spike/cdp-stage3a-e2e.mjs`：裁定者切割裁定（待裁定对比 → 开始 → 包含差异边界 → 保存 → 确认 → 生成 3 统一要素）；ann1 要素工作台（P1 GM/GM-L、P2 SM/SM-C、P3 IS、保存草稿、提交）；ann2 HTTP 提交差异标签；裁定者开始并附 P2 批注全部打回；ann1 从“我的任务”查看批注页并重提；取消裁定 → 双方重提 → 移交专家 → 专家在“我的任务”进入、选择 GM-O、保存并确认；ann1 关系工作台建立 J(P1,P2) + 嵌套 S(J(P1,P2),P3)、图示 5 节点 4 边、保存并提交；ann2 HTTP 仅提交 J；adj 关系裁定采用差异关系、图示同步、保存并确认 → 任务完成；ann1 结果页显示最终图示（5 节点 4 边）与来源映射；SVG/PNG 导出自动渲染上传并下载校验（SVG `<svg wid…`、PNG `89504e47…`）；1280 无横向溢出。结果 `STAGE3A-E2E-OK`，日志 `.spike/stage3a-e2e.log`。
  - `.spike/cdp-stage3a-export-extra.mjs`：结果页补充导出 JPG（`ffd8ff…`）、XLSX（Office ZIP `504b…`）、JSON（含 `taskId`/`taskName`），下载校验通过：`STAGE3A-EXPORT-EXTRA-OK`，日志 `.spike/stage3a-export-extra.log`。
  - 截图：`.spike/stage3a-shots/`（切割待裁定/裁定中/已确认、要素工作台、要素待裁定/已打回、批注页、移交面板/已移交、专家裁定/已确认、关系工作台/图示、关系待裁定/图示/已确认、结果/图示/导出、1280 等）。
- 未执行/限制：完整键盘/读屏人工走查；真实浏览器鼠标拖拽节点后的布局持久化；要素/关系裁定阶段的手动标签/关系新增删除与整份采纳按钮真实浏览器操作；专家打回分支；多文书 ZIP 真实浏览器；C 的 014/015 测试接入共享向量；A 独立复跑教学真实链路；013 对齐参考线与画布级撤销/重做未实现。

## 风险 / 待确认与遗留

- 契约 0.9.0 新增字段为向后兼容补充，但需团队评审确认；B 提出的单记录裁定、客户端 result + 服务端来源推导、切割 F1 含起止点、默认基底口径已由 A 验收接受并记录在 010。
- 前端使用指南 v1.2 全量标签/关系目录，接口未向工作台返回任务指南标签子集，指南声明子集时超范围标签由服务端 422 拒绝（已在 008/009 记录）。
- 012 图片导出为前端从当前最终版本自动渲染（X6 SVG / canvas PNG/JPG）再上传；JPG/PNG 在无 GPU 无头 Edge 上验证成功。
- 014–016 状态推进依据 C 的真实 MySQL/API/Edge 证据与 A 对合并后自动化门禁的复核；若要求 A 独立复跑教学链路或 C 接入共享向量，作为后续小任务处理。
- 真实“失败导出重试/多文件 ZIP/跨任务过期上传/匿名拒绝”沿用 B 的单测/负向矩阵，本轮未在真实浏览器复测。

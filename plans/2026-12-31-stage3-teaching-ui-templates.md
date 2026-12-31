# 阶段 3 A 侧｜014–016 教学 UI 模板（mock 先行）

- 日期：2026-12-31
- 负责人：A / DeepSeek Harness
- 分支：`feat/stage3-teaching-ui-templates`（基于阶段 2 验收后的 `main` `db91021`）
- 关联 Spec：014（教师发布与管理作业）、015（学生做作业与结果对比）、016（作业统计）；阶段 3 工作文档 A 侧职责。
- 前置状态：008–012 的接口/领域仍处准备稿且契约未冻结；C 的阶段 2 准备稿明确列出“A 的 014–016 UI 模板未交付，C 页面接线等待模板”。本分支按工作文档“前端可在 mock 上先行”的约定，只交付 UI 模板、共享组件、合成 mock 与页面状态，不改契约/后端/迁移，不改 Spec 状态，也不替代 C 的页面 API 接线。

## 范围

- 共享领域与 mock：按指南 v1.2/原型标签体系定义要素类型（非命题 6 类 + 命题 4 类）、GM/SM 子类型、5 种关系类型与元数；提供合成文书、预切片段、参考答案、学生作答与结果/统计 fixture；提供清晰的 mock 数据函数供 C 后续替换为真实 API。
- 路由与模板：
  - `/homework`：教师/学生两种角色的作业列表（四态、空结果、错误重试）。
  - `/homework/new`：教师发布作业（类型、指南、文书摘要/预切片段、在线参考答案编辑、发布校验与成功）。
  - `/homework/:homeworkId`：教师查看作业与参考答案（只读）。
  - `/homework/:homeworkId/do`：学生做作业（命题：预切片段选择 + 标签/子类型；关系：固定要素只读 + 关系建立；单次提交）。
  - `/homework/:homeworkId/result`：学生结果对比（参考答案 vs 本人、差异高亮、正确率、只读）。
  - `/homework/:homeworkId/stats`：教师统计（仅提交人数与平均正确率，无学生明细；无提交显示“暂无提交”）。
- 共享组件：标签选择器、要素作答编辑器、关系作答编辑器、结果对比视图。
- 样式与可访问性：沿用既有设计系统；表单/按钮可键盘操作、错误关联、焦点可见；1440/1280 响应式。
- 非目标：不实现 C 的教学后端/契约/迁移/真实页面接线；不实现 008–012；不修改 014–016 Spec 状态。

## 设计与口径对齐

- 依据 Specs 014–016 草案（优先于原型旧口径）：
  - 教师不能删除/修改已发布作业（删除为 P1，不在本期）；发布页不提供“导入参考答案文件”，参考答案在模板内直接标注（正式契约/导入格式后续确认，模板暂用 mock 文档与在线编辑）。
  - 命题正确率说明采用当前 015 BR-07：交集 ÷（参考答案要素数 + 学生多出要素数）；关系采用规范化表达式 Jaccard；模板结果页展示 mock 示例 `1 ÷ (2 + 1) = 0.3333`（33.3%）。
  - 统计页只显示聚合提交人数与平均正确率，不展示学生明细表（Spec 016 BR-05 非目标）。
- 标签/关系代码来自指南 v1.2 与原型 `prototype/spec/02-数据模型与标签体系.md`：非命题 `IS/AS/SS/JG/JD/Non-O`，命题 `GM/SM/GF/SF`；GM 子类型 `GM-L/I/U/M/O`，SM 子类型 `SM/SM-C`（无 GM-C）；关系 `S/A/J/M/I`（S/A/M 恰好 2，J/I 至少 2）。

## 实施步骤（TDD）

1. 领域：`frontend/src/domain/teaching.ts`（标签目录、关系表达式展示、预切片段、百分比格式）及 Vitest 单元测试。
2. mock：`frontend/src/mocks/teaching.ts`（合成文书/作业/提交/统计；仅模板用，不改正式数据）。
3. 组件：`TeachingTagPicker.vue`、`ElementAnswerEditor.vue`、`RelationAnswerEditor.vue`、`HomeworkResultCompare.vue`。
4. 视图与路由：`HomeworkListView`、`HomeworkPublishView`、`HomeworkDetailView`、`HomeworkDoView`、`HomeworkResultView`、`HomeworkStatsView`；替换 `/homework` 占位并新增路由。
5. 样式：`styles/teaching.css`，沿用 tokens/stage 组件；检查 1440/1280 无横向溢出。
6. 测试：领域 + 组件/视图交互 + 路由（角色/入口/四态/添加要素/关系/提交/结果/统计空态）。
7. 记录：本计划、A 日志、`specs/README` 仅记录模板状态（不改 Spec 状态）；提交 PR，由 C 后续接线。

## 风险 / 待确认

- Spec 014–016 仍为草案；模板按当前草案设计，若最终契约变更，UI 需同步调整（尤其是答案 JSON、差异结构、统计精度、预切边界存储）。
- C 准备稿中的 A 待确认项（结构化指南标签目录、答案/差异 Schema、幂等/迁移等）不在本模板中擅自冻结；以 mock 类型与注释标注“模板草案字段”，留给 A/B/C 契约评审。
- 模板使用 mock 数据时，教师/学生权限只按当前会话权限位做视图级展示限制；正式接口权限由 C 的后端与真实页面接线实现。

## 结果（2026-12-31 19:23）

- 已交付：
  - 领域/数据：`frontend/src/domain/teaching.ts`（指南 v1.2 标签目录、GM/SM 子类型、S/A/J/M/I 元数、预切片段、关系表达式、模板判分与百分比）、`frontend/src/mocks/teaching.ts`（合成文书/作业/作答/结果/统计，提供 `resetTeachingMocks` 与异步 mock 函数）。
  - 共享组件：`TeachingTagPicker.vue`、`ElementAnswerEditor.vue`、`RelationAnswerEditor.vue`、`HomeworkResultCompare.vue`。
  - 视图与路由：`HomeworkListView`（`/homework` 教师/学生两种形态）、`HomeworkPublishView`（`/homework/new`）、`HomeworkDetailView`（`/homework/:homeworkId`）、`HomeworkDoView`（`/homework/:homeworkId/do`）、`HomeworkResultView`（`/homework/:homeworkId/result`）、`HomeworkStatsView`（`/homework/:homeworkId/stats`），均挂在 `teaching` 访问级别下，替换原 `/homework` 占位。
  - 样式：`frontend/src/styles/teaching.css`（沿用 tokens/stage 体系，1120/800 响应式）。
- 验证：
  - 前端 `pnpm test`：**22 test files / 104 tests 通过**（新增教学领域 6、列表 4、发布 3、做作业 3、结果 3、统计 3、详情 2、两类编辑器各 3、教学路由 1）。
  - 前端 `pnpm build`：**exit 0**；后端 `mvn test`：**130 tests，0 failures，0 errors**（后端未改动，回归确认）。
  - Mock 模式真实浏览器走查（`vite preview` + 无头 Edge，mock 账号 teacher01/student01，不需要后端）：教师作业列表、发布页空态/命题示例答案/关系示例答案、统计页、教师参考答案详情；学生作业列表、做作业页、已提交关系作业结果对比页均正常；1440 宽无横向溢出；另以 1280 视口复查教师列表、关系发布页、学生做作业页，`scrollWidth == innerWidth`。截图与日志在 ignored `.spike/teaching-shots`、`.spike/teaching-ui-smoke.log`、`.spike/teaching-1280.log`（不提交）。
- 结果范围：仅教学 UI 模板与 mock 数据；014–016 Spec 仍为草案，未改契约/后端/迁移/Spec 状态。C 后续用真实教学 API 替换 `mocks/teaching.ts` 调用并补接线验收；008–012 仍等待 B 契约冻结，本分支未开始。

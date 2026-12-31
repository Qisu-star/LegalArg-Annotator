# 阶段 0｜B 端模块设计（task / annotation / adjudication / export）

- 日期：2026-12-26
- 负责人：B
- 状态：阶段 0 文档 / 骨架已验收（2026-12-26）；阶段 1 实现见各 Spec 计划
- 依据：需求文档 v1.1（正式定稿）、设计文档 v1.3（定稿）、标注指南 v1.2、Specs 004–012、架构说明 v1.1、`CLAUDE.md`、`AGENTS.md`
- 说明：本文件取代此前基于 Specs 推演的阶段 0 草案（v1）。本稿以需求 v1.1 与设计 v1.3 为数据、状态和规则的主要依据；HTTP 操作清单以 Specs 004–012 的较新接口约定为准。本文不实现业务功能，也不修改现有代码行为；所有需要 A/C 确认的地方在第 7 节集中列出。

> **阶段 0 验收注记（2026-12-26，A）**：B 的阶段 0 文档 / 骨架交付已通过验收，验收记录见 [`plans/2026-12-26-stage0-acceptance.md`](./2026-12-26-stage0-acceptance.md)。主键统一 ULID（D-01）；`GET /users/assignable` 归 C 的 user 模块实现（D-02）；`requestId` 仅 006 提交、010 开始裁定 / 确认、012 发起导出、015 学生提交必填且放在 JSON body（D-03）；012 图示上传契约已补（D-04）；A 确认 B 负责 004/005/012 页面接线，A 提供模板（D-05）。第 7 节其余待确认项留到对应 Spec 开工前评审；B 开始阶段 1 前请更新本计划正文与清单状态。
>
> **阶段 1 回填（2026-12-31，B）**：已按验收决议执行 D-01–D-05。阶段 1 的 004–007 实现计划与结果见 [`plans/004-task-creation.md`](./004-task-creation.md)、[`plans/005-my-tasks.md`](./005-my-tasks.md)、[`plans/006-007-annotation-cutting.md`](./006-007-annotation-cutting.md)；006/007 当前实现切割阶段，`GET /users/assignable` 与用户查询在 C 的 user 模块补了最小实现，需 C/A 评审。第 7 节其余待确认问题未在阶段 1 全部关闭，继续留待后续 Spec / 评审处理。

## 0. 阶段 0 交付清单

阶段 0（M0）中 B 负责“任务、标注、裁定、导出的领域模型、数据表/迁移草案与接口清单，搭建后端模块骨架，并确认 004/005/012 的页面接线与共享规则边界”。完成情况：

- [x] 依据需求 v1.1、设计 v1.3、指南 v1.2 重读并校正模块设计
- [x] 模块边界与依赖说明（第 2 节）
- [x] 领域模型与版本模型（第 3 节）
- [x] 数据表/迁移草案（第 4 节）
- [x] 接口清单与设计附录 A 的差异清单（第 5 节）
- [x] 后端模块骨架（`backend/.../modules/`，见同批新增的 `package-info.java`）
- [x] 页面接线与共享规则边界（第 6 节，待 A、C 确认）
- [ ] A、C 评审并确认第 7 节待确认项
- [x] 进入仓库、提交 PR 与项目组评审（PR #5 已合并；验收见 `plans/2026-12-26-stage0-acceptance.md`）

## 1. 文档依据、优先级与本稿口径

### 1.1 冲突时的优先级

按需求 v1.1 §0.2、`CLAUDE.md` 与 `specs/README.md`：

1. **标注体系**（要素、子类型、关系、切割规则、图示、一致性）以**指南 v1.2**为准。
2. **功能有无与范围边界**以**需求 v1.1**为准；设计文档不得扩大或缩减需求。
3. **技术设计与数据模型**以**设计 v1.3**为准；与指南/需求冲突时按第 1、2 条处理，并记录设计文档待修订处。
4. **当前 HTTP 接口**以 Specs 004–012 与 `contracts/openapi.yaml` 为工作依据；设计 v1.3 附录 A 是较早版本，差异见 5.8，需在契约评审中同步修订设计文档附录 A。
5. 协作过程按 `CLAUDE.md` / `AGENTS.md`。

### 1.2 本稿采用的默认口径（第 7 节列为待 A/C 确认）

| # | 口径 | 本稿处理 | 依据 |
| --- | --- | --- | --- |
| 1 | **阶段记录初始化** | 任务创建时每份文书只建立当前“切割”阶段一条 `document_stage` 记录；上一阶段确认后插入下一阶段记录，不设置 `not_started` 状态 | 设计 v1.3 §4.4.4 的状态枚举无 `not_started`；Spec 004 AC-07 只要求创建后进入切割阶段；Spec 010 要求确认后推进阶段 |
| 2 | **取消裁定后的阶段状态** | 回到 `annotating`（标注中），不是“待裁定” | 需求 ADJ-54 与 Spec 011 BR-05；设计 v1.3 §4.2.6 迁移表中的“取消→待裁定”一行视为待修订 |
| 3 | **草稿与版本** | 草稿不进入版本历史、不生成 `annotation_version`/`cutting_version`；`annotation_version`/`cutting_version` 的 `status` 不使用 `draft`，草稿另存 | 需求 §5.2/§5.3、Spec 006；设计 v1.3 §4.5.4 明确“草稿不进入版本历史”，但附录 B 的 `annotation_version.status` 含 `draft`，需设计同步修订 |
| 4 | **统一版本/最终版本** | 切割、要素、关系三个阶段裁定确认后的统一版本都是 `adjudication_version`（`status=confirmed`）；其 ID 即下一阶段和导出使用的版本 ID（如设计 §4.6.8 的 ADJ-204）；提交版本仍存于 `cutting_version`/`annotation_version` | 设计 v1.3 §3.9、§4.6.7（“新增 confirmed 的 adjudication_version”）、§4.6.8（ADJ-204 作为统一切割版本） |
| 5 | **确认版本的快照** | `adjudication_version` 增加 `snapshot_json` 保存确认时的完整快照；提交版本的 `cutting_unit`/`element`/`relation` 明细不作为最终快照的唯一来源 | 设计 v1.3 §3.9、§4.6.7 要求“保存完整快照”，但表清单未给出承载字段；本稿作为补全提案 |
| 6 | **主键** | 所有业务主键使用 **ULID，`char(26)`**；时间使用 `Instant`/ISO 8601 UTC | 设计 v1.3 §4.1 |
| 7 | **幂等** | 所有写操作携带 `requestId`，服务端 5 分钟内去重 | 设计 v1.3 §3.8.2、§4.1；实现存储方式待定（第 7 节） |
| 8 | **论证图示导出** | 图示由前端（X6）渲染并导出 PNG/SVG 后上传，服务端不重绘图形，只负责接收/打包/记录/下载 | 设计 v1.3 §3.6、§4.7.3、§4.8 |
| 9 | **设计附录 A 中的 `GET /tasks/{id}`** | 本批 B 的接口清单不纳入；Spec 005 明确不提供任务详情页；如果后续契约需要，再评审补充 | 需求 TSK-17、Spec 005 非目标 |
| 10 | **`relation.kind` 与要素引用** | `relation.kind` 存最外层运算符码（S/A/J/M/I），不存中文类型名，显示类型由运算符推导；要素按需求 1:1 规则只引用一个切割单元（设计 §4.2.3 的 `unitIds` 改为单值或长度恒为 1） | 设计 v1.3 §4.12 列 `relation.kind`；需求 ANN-25 要求类型名称由运算符推导、§2.2 要求 1:1。两处需设计同步修订 |

### 1.3 本版相对上一版草案的修正

- 主键从“字符串 ID”改为 **ULID char(26)**；字段名改为设计文档的命名（`doc_id`、`author_id`、`creator_id`、`latest_version_id` 等）。
- `annotation_slot` 使用 `latest_version_id`；`annotation_version.status` 去掉 `draft` 用法；设计表清单中的 `task_member.role` 包含 `creator`，创建者同时写入成员表。
- **不再**为每份文书预建三个 `document_stage` 行，也**不再**使用 `not_started`。
- **最终统一版本改为 `adjudication_version`（confirmed）**，不再假设最终版本是 `cutting_version`/`annotation_version` 的一行；增加完整快照的承载提案。
- 取消裁定后的状态按需求改为 `annotating`；不再采用设计 §4.2.6 的“待裁定”。
- 所有写操作均按设计带 `requestId`、5 分钟去重；不再把创建任务的幂等列为“可选”。
- 012 的图示导出按设计 v1.3 采用**前端渲染、服务端打包**，不再假设后端重绘；需要补充上传接口的契约（见第 7 节）。
- 接口清单以 Specs 004–012 为准；设计附录 A 的旧提交路径、批注 POST、任务详情等差异单列在第 5.8 节。

## 2. 模块边界与依赖

### 2.1 模块职责

| 模块 | 职责 | 主责 Spec | 依赖 |
| --- | --- | --- | --- |
| `task` | 任务创建、五步向导后端、文书导入与裁判理由提取、人员/角色、任务列表、任务级访问策略、文书与阶段状态初始化 | 004、005 | C 的 user、guide；认证上下文；`common` |
| `annotation` | 三个阶段的草稿、读取本人状态、提交、版本、当前有效版本、共享标注规则（标签、关系表达式、一致率、序号、切割无损等） | 006–009 | `task`；C 的 guide（标签体系） |
| `adjudication` | 待裁定查看、开始裁定、差异对齐、拼装草稿、确认采纳、来源映射、打回批注、取消、专家移交 | 010、011 | `annotation`、`task` |
| `export` | 最终结果查看、异步导出、进度与记录、文件下载、导出快照 | 012 | `adjudication`、`task`；A 的图示渲染结果 |
| `teaching`（C） | 作业、提交、参考答案、判分、统计 | 014–016 | 复用 `annotation` 暴露的共享规则 |

代码分层按架构说明：`controller / application / domain / repository / dto / entity`。模块之间不直接访问对方 Repository/Mapper；跨模块只调用应用服务或领域接口；Controller 不含业务规则；领域层为纯 Java。

### 2.2 设计 v1.3 中的核心服务对应关系

| 模块 | 设计 v1.3 中的关键构件 |
| --- | --- |
| task | `TaskController`、`TaskService`、`TaskStateMachine`、`TaskRepository`、`TaskAccessInterceptor` |
| annotation | `CuttingController/Service`、`ElementController/Service`、`RelationController/Service`、`AnnotationRepository`、`DraftService`、`TagCatalog`、`RelationExpr`、`CuttingConsistency`、`AnnotationConsistency`、`ElementOrder`、`AnnotationFactory` |
| adjudication | `AdjudicationController/Service`、`DiffAligner`、`AssemblyBuilder`、`CommentService`、`StagePolicy`、`AdjudicationRepository`、`AdjudicationFactory` |
| export | `ExportController/Service`、导出管线（`SnapshotFilter`、`DiagramFilter`、`TableFilter`、`SerializeFilter`、`PackageFilter`） |
| 公共 | `PermissionPolicy`、`JwtAuthenticationFilter`、`GlobalExceptionHandler`、统一错误体、分页/幂等公共能力 |

任务级权限由 B 提供 `PermissionPolicy`/`TaskAccessInterceptor`；认证、JWT、登录态由 C 的 auth 模块提供。权限表按设计 §4.3.4 与需求 §3.3 实现，不把权限判断散落在各 Controller。

### 2.3 与 A、C 的边界

- **A**：UI/UX 设计、设计系统、公共前端壳、006–011 工作台前端、013 图示前端、`contracts/openapi.yaml` 维护与前端类型生成、整体集成；B 负责 004/005/012 的页面功能接线（工作文档表 2.2，启动会确认）。
- **C**：001 认证、002 用户与权限位、003 指南、014–016 教学；B 的 004 依赖 C 的人员与指南服务；C 的教学判分复用 B 的共享规则。
- **B**：提供 004/005/012 页面接线；不修改公共组件、不另起一套设计 token。

### 2.4 共享领域规则边界

B 维护、C 复用的规则至少包括：

- `TagCatalog`：15 个叶子标签、GM/SM 子类型、一级/二级标签合法性；
- `RelationExpr`：S/A/J/M/I 的元数、方向、嵌套、渲染与规范化；
- `ElementOrder`：按统一切割单元位置派生要素序号；
- `CuttingConsistency`：切割单元边界的两两 F1 及最小值；
- `AnnotationConsistency`：要素（区间+标签）一致占比、关系规范化表达式 Jaccard；
- `DiffAligner`、`AssemblyBuilder`：差异对齐、拼装与来源映射规则；
- 共享 JSON 测试向量（`testdata/`，架构 v1.1 §2.9；供 JUnit 与 Vitest 共用）。

C 的教学判分（`HomeworkScorer`）应调用 B 的领域接口或应用层规则服务，不复制第二套规则。具体跨模块接口名在 B/C 对齐后确定。

## 3. 领域模型

### 3.1 核心对象与聚合

| 对象 | 说明 | 所属模块 |
| --- | --- | --- |
| Task | 任务；名称、创建者、指南、整体状态 | task |
| TaskMember | 任务成员与角色：creator / annotator / adjudicator / expert | task |
| Document | 文书：名称、全文、裁判理由起止偏移、原文件路径 | task |
| DocumentStage | 每份文书各阶段的执行状态 | task |
| CuttingVersion | 切割阶段的**提交版本**；有作者和状态 | annotation |
| CuttingUnit | 切割版本中的单元（全文偏移 + 顺序） | annotation |
| AnnotationVersion | 要素/关系阶段的**提交版本**；有作者、阶段和状态 | annotation |
| AnnotationSlot | 每个用户在每个阶段的当前有效提交版本指针 | annotation |
| Element | 要素提交版本中的要素（标签、子类型、对应切割单元） | annotation |
| Relation | 关系提交版本中的关系（运算符、操作数） | annotation |
| AdjudicationVersion | 裁定工作记录与裁定版本：草稿 / 已确认最终版本 / 打回 / 取消；保存基底、选择、编辑、来源映射 | adjudication |
| SourceMapping | 最终裁定版本中每个对象的来源 | adjudication |
| Comment | 打回时对整份/差异项/要素的批注 | adjudication |
| ExportRecord | 导出记录 | export |

C 侧：`User`、`Guide`、`Homework`、`Submission`，B 只通过应用服务/领域接口引用。

**聚合边界（设计 v1.3 §3.9）：** Task 聚合成员与文书；Document 聚合切割版本；AnnotationVersion 聚合要素/关系；AdjudicationVersion 聚合来源映射与批注。导出模块只读最终裁定快照。

### 3.2 标注领域规则摘要（依指南 v1.2 与需求 v1.1）

- **15 个叶子标签**：非命题要素 6 个（IS、AS、SS、JG、JD、Non-O）；命题要素：GM（子类型 GM-L、GM-I、GM-U、GM-M、GM-O）、SM（子类型 SM、SM-C）、GF、SF。GM/SM 必须选子类型，其余一级标签不能带子类型。
- **要素序号**：按切割单元在原文中的位置派生 P1…Pn；不落库，避免重排后不一致（设计 §4.2.3）。
- **关系类型**：S（支持，支持者→被支持者）、A（反对，反对者→被反对者）、M（匹配，个别→一般）、J（组合）、I（同一）。S/A/M 恰好 2 个有序操作数；J/I 至少 2 个且无方向；重复操作数、环形引用、引用不存在对象均非法；关系可嵌套引用同一版本中已建关系。
- **切割**：句号/分号一级边界；逗号二级考查；顿号不切；双引号整体；单元首尾相接、按序拼接必须无损还原裁判理由。
- **一致性**：
  - 切割：两两边界集合 F1 的最小值（标注员多于 2 时取全部两两组合的最小值）；**严格 > 0.80** 才能确认，恰好 0.80 不通过；
  - 要素：对齐后（区间 + 一级标签 + 二级标签）完全一致的占比，取两两平均供参考；
  - 关系：规范化表达式集合的 Jaccard，取两两平均供参考；
  - 只有切割阶段有硬门槛。
- **关系规范化**：界面/导出保留录入顺序；差异比较、教学判对使用规范化表达式（J/I 操作数按最小要素序号升序，递归处理嵌套）。
- **来源映射**：最终版本中每个切割单元/要素/关系对应一条来源记录（继承基底 / 来自某提交版本 / 裁定者编辑），设计 §4.2.5 与需求 ADJ-00。

### 3.3 版本模型（核心）

#### 3.3.1 提交版本与当前有效版本

- 每次标注提交产生一条新的 `cutting_version`（切割）或 `annotation_version`（要素/关系），版本只追加、不覆盖旧版本（历史版本仍可按时间查询）。
- 每个（任务、文书、阶段、作者）在 `annotation_slot` 中有一条记录，`latest_version_id` 指向当前有效提交版本（设计 §4.5.3）。切割阶段指向 `cutting_version`，要素/关系阶段指向 `annotation_version`。
- 提交版本状态使用 `submitted / adopted / rejected`；裁定确认时，被采纳的来源版本标记为 `adopted`，其余参与版本标记为 `rejected`（Spec 010 BR-07）。`annotation_version.status` 的 `draft` 不使用（见第 1.2 节）。
- 提交版本的明细：
  - `cutting_unit`：`version_id`、`start`、`end`、`seq`；
  - `element`：`version_id`、切割单元引用、一级/二级标签；
  - `relation`：`version_id`、`kind`（运算符码）、`operands_json`；
  - 关系阶段布局保存为版本的一部分（`annotation_version.layout_json` 提案，设计 §4.7.3 要求“布局随标注版本保存”）。

#### 3.3.2 裁定版本与统一版本

按设计 v1.3 §4.6.7/§4.6.8：

- 裁定者“开始裁定”创建一条 `adjudication_version` 草稿记录（`status=draft`），保存基底版本 `base_version_id`、`selections_json`、`edits_json` 等；原提交版本不变。
- 确认采纳时在事务内**新增**一条 `adjudication_version`（`status=confirmed`），保存最终快照和来源映射，并将该 ID 作为本阶段统一版本 ID（例如 ADJ-204）。下一阶段以该 ID 对应的快照作为输入。
- 因此：
  - 切割确认后的“统一切割版本” = 一条 confirmed 的 `adjudication_version`；
  - 要素确认后的“统一要素版本” = 一条 confirmed 的 `adjudication_version`；
  - 关系确认后的最终版本 = 一条 confirmed 的 `adjudication_version`，它包含切割、要素与关系结果（需求 TSK-05）。
- 提交版本（`cutting_version`/`annotation_version`）只承载各标注员的提交；`source_mapping.version_id` 指向 confirmed 的 `adjudication_version`，`object_ref` 指向最终快照中的对象。
- 确认版本必须保存完整快照（设计 §3.9、§4.6.7；需求 ADJ-00）。**设计表清单未列出快照字段**，本稿建议在 `adjudication_version` 增加 `snapshot_json`（见第 4 节与第 7 节）。如果团队决定采用规范化的最终快照表，则需补充相应表并同步修改本节。
- 草稿版本的 `selections_json`/`edits_json` 可反复保存；确认时重新校验，防止裁定期间数据变化。打回/取消时草稿作废、阶段回到 `annotating`；再次开始时创建新的草稿记录。

#### 3.3.3 快照内容（建议）

`adjudication_version.snapshot_json` 建议包含：

- 切割阶段：最终切割单元列表（对象 ID、seq、start、end）；
- 要素阶段：最终要素列表（对象 ID、对应切割单元 ID、一级标签、二级标签）；
- 关系阶段：最终切割单元、要素、关系（对象 ID、kind、operands、规范化表达式）与布局；
- 每条对象最终由 `source_mapping` 单独记录来源，不从快照反推。

快照结构属于契约/设计评审范围，具体 JSON Schema 在对应 Spec 实现时确定。

### 3.4 状态机

#### 3.4.1 Task

对外只有两种状态：`in_progress`（进行中）与 `completed`（已完成）；创建后唯一允许的推进是全部文书全部阶段完成后变为 `completed`。任务没有删除状态，也没有人员/文书/指南调整操作。

#### 3.4.2 DocumentStage

设计 v1.3 的阶段状态枚举只有四种：

```text
annotating ──全部标注员提交──► pending_adjudication ──开始裁定──► adjudicating
     ▲                                                               │
     └──────────── 全部打回 / 取消裁定（作废草稿、解锁）────────────┘
adjudicating ──确认采纳──► completed
```

- 每份文书每个阶段一条 `document_stage` 记录；创建任务时只建立切割阶段的 `annotating` 记录；切割确认时创建要素阶段行（`annotating`），要素确认时创建关系阶段行；关系确认时该文书全部阶段完成。
- `pending_adjudication` 且尚未开始裁定时，标注员仍可保存草稿、重新提交（Spec 006 / 需求 TSK-03）。
- `adjudicating` 时阶段锁定；再次开始裁定、提交、保存草稿均被拒绝。
- **取消裁定**与**全部打回**都回到 `annotating`（需求 ADJ-54；Spec 011）；设计 §4.2.6 中“取消→待裁定”待修订。
- “我的任务”中的七个内部步骤文案（待切割 / 切割待裁定 / 待要素标注 / 要素待裁定 / 待关系标注 / 关系待裁定 / 已完成）由 `stage + stage_status` 及当前用户角色推导；被打回时显示“已打回（待重新标注）”。

#### 3.4.3 AdjudicationVersion

- 状态按设计：`draft / confirmed / rejected / cancelled`。
- 开始裁定：创建 `draft`；保存草稿只更新该记录的选择/编辑；确认采纳：新增 `confirmed` 最终版本；全部打回/取消：对应裁定工作记录进入 `rejected`/`cancelled`；
- 同一（文书、阶段）同时只允许一个进行中的草稿：设计 §4.12.2 要求用“部分唯一索引”；MySQL 8 无原生部分唯一索引，建议用条件更新 `document_stage` 状态 + 事务/唯一约束组合实现，或使用生成列唯一索引，需在迁移评审时确定；
- 确认后不可再编辑、取消或打回；重复确认返回 `ALREADY_CONFIRMED` 并带回原 `adjudicationVersionId`；并发确认只能一个成功。
- 设计 §4.6.7 未明确原 `draft` 记录在确认后的状态（保留为 `draft`、改为其他状态或删除）以及草稿 ID 与最终版本 ID 的关联。本稿暂按“保留过程记录、最终版本另起 confirmed 记录”处理；具体终止状态待 A/C 确认（第 7 节）。

#### 3.4.4 ExportRecord

- 状态：`pending → running → completed` 或 `failed`；失败可重新发起新的导出，不覆盖已成功产物。
- 导出任务由进程内队列执行（不引入 MQ）；`export_record` 写入后接口立即返回；进度 0–100。
- 任务完成后才可查看/导出；导出后结果只读、任务/记录不删除。

### 3.5 关键不变量

- 任务：至少 1 名创建者、至少 2 名不同标注员、恰好 1 名裁定者、专家可选；所有成员为普通用户；管理员不得作为成员；专家必须具备 `expert` 权限位；创建者可作为角色同时存在。
- 创建任务的原子性：任务、成员、文书、阶段记录、指南已使用标记要么全部成功，要么全部回滚；失败不得留下半成品（需求 TSK-16、Spec 004 BR-08）。
- 任务创建后不可调整人员/文书/指南，不提供删除（需求 TSK-22/TSK-24）。
- 提交版本只追加；`annotation_slot.latest_version_id` 指向每人每阶段当前有效版本；历史版本保留。
- 最终统一版本与来源映射必须在同一事务内生成；确认失败不得产生版本、来源映射或推进阶段。
- 切割无损、要素 1:1、关系元数/方向/引用完整性、80% 切割门槛按指南/需求执行。
- 普通用户只看到本人参与的任务；管理员只看到任务元数据与导出记录元数据；管理员不能看文书正文、标注/裁定内容、导出文件，也不能导出结果内容。
- 任务/版本/批注/来源映射/导出记录不物理删除；所有写操作 `requestId` 幂等窗口 5 分钟（设计 v1.3 §4.1）。

### 3.6 权限矩阵（需求 §3.3 与设计 §4.3.4 摘要）

| 动作 | 管理员 | 任务创建者 | 标注员（被分配） | 裁定者 | 专家（移交后） |
| --- | --- | --- | --- | --- | --- |
| 查看管理员任务管理（全部元数据） | 是 | 否 | 否 | 否 | 否 |
| 查看“我的任务”（本人参与） | 否 | 是 | 是 | 是 | 是 |
| 创建任务 | 否 | 是（本人为创建者） | 否 | 否 | 否 |
| 编辑切割/要素/关系 | 否 | 若同时是标注员才可 | 是（本阶段本人） | 否 | 否 |
| 开始/确认/打回/取消裁定、批注 | 否 | 否 | 否 | 是 | 是（仅移交后阶段） |
| 移交专家 | 否 | 否 | 否 | 是（任务配置了专家时） | 否 |
| 查看/导出最终结果 | 否 | 是（任务完成后） | 是（任务完成后） | 是（任务完成后） | 是（任务完成后） |
| 删除任务 | 否 | 否 | 否 | 否 | 否 |

说明：权限由服务端执行；前端置灰/隐藏只是体验；专家在未移交时无裁定权；原裁定者在移交后对该阶段的写操作返回 403；任务级角色与账号权限位（学生/教师/专家）是两个维度。

## 4. 数据表与迁移草案

### 4.1 表清单

**设计 v1.3 §4.12 列出的主要表（C 侧表仅列名）：**

| 表 | 用途 | 本稿说明 |
| --- | --- | --- |
| `user` | 账号与权限位 | C 模块；B 只读/调用 |
| `guide` | 指南与标签体系 | C 模块；任务引用指南 |
| `task` | 任务 | B |
| `task_member` | 任务成员与角色 | B |
| `document` | 文书 | B |
| `document_stage` | 任务 × 文书 × 阶段状态 | B |
| `cutting_version` | 切割提交版本 | B |
| `cutting_unit` | 切割单元 | B |
| `annotation_version` | 要素/关系提交版本 | B |
| `annotation_slot` | 每人每阶段最新有效版本 | B |
| `element` | 要素提交版本内的对象 | B |
| `relation` | 关系提交版本内的对象 | B |
| `adjudication_version` | 裁定草稿与裁定版本 | B |
| `source_mapping` | 来源映射 | B |
| `comment` | 打回批注 | B |
| `export_record` | 导出记录 | B |
| `homework` / `submission` | 教学 | C 模块 |

**设计表清单未列出、但本稿建议补充/需在评审中确认的表（详见 4.3）：**

- `annotation_draft`：设计 §4.5.4 要求按（taskId, docId, stage, authorId）唯一保存一条草稿，但表清单未列出；
- `document_import`：004 的导入/提取/创建向导需要一个临时的全文/文件记录（可用其他实现替代）；
- 幂等记录：公共实现（表或进程内缓存/Redis 等，团队定；当前仅单实例）；
- 审计/操作日志：设计 §6.2 要求登录、裁定、导出、权限变更写审计日志；不单列业务表，按公共审计组件实现。

### 4.2 主要字段草案

> 主键全部建议 `char(26)`（ULID）。以下“设计列”取自设计 v1.3 §4.12/附录 B；“补全”为本稿按需求/TDK 补的字段，凡涉及设计未明确处均在第 7 节标注。

#### task

- `id` char(26) PK
- `name` varchar（任务名称，需求 TSK-16；具体长度待定）
- `creator_id` char(26)
- `guide_id` char(26)
- `status` varchar(24)：`in_progress` / `completed`（设计界面显示“进行中/已完成”）
- `created_at`、`updated_at`、`completed_at`（可空）
- 索引 `(creator_id, status)`（设计 §4.12）

#### task_member

- `id` char(26) PK
- `task_id`、`user_id` char(26)
- `role` varchar(16)：`creator` / `annotator` / `adjudicator` / `expert`（设计附录 B）
- `created_at`
- 唯一 `(task_id, user_id, role)`（设计 §4.12.2）
- 创建任务时写创建者行和各角色行；同一用户兼多个角色时多行。

#### document

- `id` char(26) PK
- `task_id`
- `name` varchar（任务内文书自定义名称，需求 TSK-12；补全）
- `original_file_name`、`file_type`、`storage_path`（上传文件信息，需求 TSK-12/架构文件存储；补全）
- `full_text` longtext
- `reasoning_start`、`reasoning_end` int（全文偏移）
- `created_at`
- 设计关键列：`id`、`task_id`、`full_text`、`reasoning_start/end`；文件/名称字段为补全。

#### document_stage

- `id` char(26) PK
- `task_id`、`doc_id` char(26)
- `stage` varchar(16)：`cutting` / `element` / `relation`
- `stage_status` varchar(24)：`annotating` / `pending_adjudication` / `adjudicating` / `completed`（设计 §4.4.4）
- `stage_locked` boolean
- `adjudication_started_at` datetime（设计 §4.12；开始裁定时写入）
- 唯一 `(task_id, doc_id, stage)`（设计 §4.12.2）
- 只建立当前阶段行；阶段推进时新增下一阶段行（第 1.2 节，待确认）。

#### cutting_version

- `id` char(26) PK
- `doc_id` char(26)
- `author_id` char(26)（提交版本作者）
- `status` varchar(16)：`submitted` / `adopted` / `rejected`（提交版本语义；设计附录 B 的 `draft` 不用于草稿）
- `created_at`
- 索引 `(doc_id, created_at)`（设计 §4.12）

#### cutting_unit

- `id` char(26) PK
- `version_id` char(26)（指向 `cutting_version`）
- `start`、`end` int（全文偏移；`start < end`）
- `seq` int（版本内顺序，设计 §4.12）
- 唯一 `(version_id, seq)`；索引 `(version_id, seq)`（设计 §4.12）
- 单元原文由 `document.full_text` + 偏移派生，不单独存。

#### annotation_version

- `id` char(26) PK
- `doc_id` char(26)
- `stage` varchar(16)：`element` / `relation`
- `author_id` char(26)
- `status` varchar(16)：`submitted` / `adopted` / `rejected`
- `layout_json` json（关系阶段布局；设计 §4.7.3 要求随版本保存；补全）
- `created_at`
- 索引 `(doc_id, stage, created_at)`（设计 §4.12）

#### annotation_slot

- `id` char(26) PK（可省略，按团队习惯）
- `task_id`、`doc_id`、`stage`、`author_id`
- `latest_version_id` char(26)（设计字段名；切割阶段指向 `cutting_version`，其余指向 `annotation_version`）
- `updated_at`
- 唯一 `(task_id, doc_id, stage, author_id)`（设计 §4.12.2）

#### element

- `id` char(26) PK
- `version_id` char(26)（指向 `annotation_version`）
- **一个切割单元引用**（设计 §4.2.3 的 `unitIds` 概念；按需求 1:1 只引用一个统一切割单元；字段可用 `unit_ids_json` 长度恒为 1 或单值 `unit_id`，待设计统一）
- `primary_label`、`secondary_label`（二级可空；标签合法性由 `TagCatalog` 校验）
- 版本内对象序号/顺序由关联切割单元的位置派生，不落库（设计 §4.2.3）
- 设计表清单：`version_id` 外键；完整字段见第 7 节待确认。

#### relation

- `id` char(26) PK
- `version_id` char(26)（指向 `annotation_version`）
- `kind` varchar(8)：最外层运算符码 `S` / `A` / `J` / `M` / `I`（设计 §4.12 有 `kind`；需求 ANN-25 要求显示类型名由运算符推导，不存中文类型名）
- `operands_json` json（元素或同版本关系引用；设计附录 B）
- 版本内关系结果类型/表达式由 kind 与 operands 派生；规范化表达式用于比对与判对。
- 设计表清单：`version_id`、`kind`、`operands_json`。

#### adjudication_version

- `id` char(26) PK
- `doc_id` char(26)
- `stage` varchar(16)：`cutting` / `element` / `relation`
- `base_version_id` char(26)（基底提交版本；设计附录 B）
- `status` varchar(16)：`draft` / `confirmed` / `rejected` / `cancelled`（设计附录 B）
- `selections_json`、`edits_json` json（设计 §4.6/附录 B）
- `adjudicator_id` char(26)、`started_at`、`finished_at`、`confirmed_at`（需求 ADJ-05 要求记录裁定者、开始/结束时间；设计表清单未全部列出，补全）
- `transferred_expert_id` char(26)、`transferred_at`（需求 ADJ-05/ADJ-22；补全）
- `snapshot_json` json（确认版本完整快照；第 3.3 节提案，见第 7 节）
- 索引 `(doc_id, stage, status)`（设计 §4.12）；文档级查询可经 `document.task_id` 关联任务
- 草稿记录与 confirmed 记录的关系见 3.4.3 待确认项。
- 备注：确认接口返回的 `adjudicationVersionId` 为 confirmed 记录 ID；设计 §4.6.8 示例 ADJ-204。

#### source_mapping

- `id` char(26) PK
- `version_id` char(26)（confirmed 的 `adjudication_version`；设计字段名）
- `object_ref` varchar(64)（对象类型 + ID，设计附录 B；如 `unit:<id>`、`element:<id>`、`relation:<id>`）
- `source_ref` varchar(128)（来源：继承基底 / 某提交版本中的对象 / 裁定者编辑；具体编码在契约/实现中定）
- 可为 `(version_id, object_ref)` 加唯一约束
- 每条最终对象必须有且仅有一条来源记录（需求 ADJ-00）。

#### comment

- `id` char(26) PK
- `adjudication_id` char(26)（被拒绝/打回的裁定记录 ID）
- `target_type`：`version` / `diffItem` / `element`（设计 §4.6.5；切割阶段的对象按实现映射到对应 target_ref）
- `target_ref` varchar(64)
- `text`、`author_id`、`created_at`
- 批注仅由全部打回产生；可见性规则见需求 §4.4 与设计 §4.6.5。

#### export_record

- `id` char(26) PK
- `task_id` char(26)
- `requested_by` char(26)（导出人；补全）
- `format` varchar(8)：`PNG` / `JPG` / `SVG` / `XLSX` / `JSON`（设计附录 B；需求 EXP-03）
- `file_name`、`guide_version`（设计 §3.8.2/§4.8.3）
- `status`、`progress`、`output_path`、`error_message`（需求 EXP-05、Spec 012；补全）
- `created_at`、`started_at`、`finished_at`
- 管理员只读记录的元数据摘要；不得返回 `output_path`/下载地址。
- 具体请求参数（格式、数据/图示范围、文件名、单图/全图）在 012 契约定稿时补齐。

#### C 侧相关表（仅引用）

- `user`：设计关键列 `id`、`system_role`、`teaching_tags`；用户名称/登录账号/显示名称与主键的关系尚未在设计表中体现，见第 7 节。
- `guide`：设计关键列 `id`、`version`（唯一）、`used`、`tag_system_json`。
- `homework`、`submission`：教学独立表，B 不访问。

### 4.3 补充表/公共能力提案

#### annotation_draft（建议新增）

- 原因：设计 §4.5.4 要求“草稿按 (taskId, docId, stage, authorId) 唯一存一条”，但 §4.12 主要表未列出草稿表；
- 字段：`id`、`task_id`、`doc_id`、`stage`、`author_id`、`content_json`、`updated_at`；
- 唯一约束 `(task_id, doc_id, stage, author_id)`；
- 草稿内容按阶段（切割单元/要素/关系+布局）序列化；覆盖式保存，不进入版本历史；
- 提交成功后草稿的保留/清理策略待定（第 7 节）。
- 备选：若团队希望把草稿也存进 `annotation_version`/`cutting_version`（设计附录 B 的 `draft` 状态），需要明确如何满足“草稿不进入版本历史”和“草案不入历史”的要求；本稿不推荐。

#### document_import（建议）

- 原因：004 的 `POST /documents/import` 返回全文并供后续 `POST /documents/extract-reasoning`、`POST /tasks` 引用；原文件仍需在创建任务前保存；
- 字段：`id`（即返回的 importId）、`created_by`、`file_name`、`file_type`、`storage_path`、`full_text`、`created_at`、`expires_at`、`consumed_at`、`consumed_task_id`；
- 仅导入人可使用；过期清理；创建任务时迁移为 `document` 并在同一事务中标记消费（文件移动的失败补偿另行设计）；
- 若设计/团队采用临时文件 token 的其他方案，可替换此表。

#### 幂等记录（建议作为公共能力）

- 设计 v1.3 要求所有写操作携带 `requestId`、服务端 5 分钟内去重；未指定存储。
- 可选实现：公共库/应用层表 `idempotency_record(user_id, operation, request_id, response_json, expires_at)`（唯一键见第 7 节），或单实例进程内缓存。
- 该能力涉及 task/annotation/adjudication/export，建议放 `common`，由 B 与 A 确定归属。

#### 审计日志

- 设计 v1.3 §6.2 要求登录、裁定、导出、权限变更审计；当前表清单未包含审计表。若需数据库持久化/查询，建议公共 `audit_log` 表；本阶段只登记需求，不擅自确定字段。
- 需求 ADJ-05 的每次裁定记录（裁定者、开始/结束、结果、移交）通过 `adjudication_version` 的字段和状态满足；批注在 `comment`。

### 4.4 约束与迁移草案

- 数据库：MySQL 8，utf8mb4；大文本 `full_text` 与结构化字段分离（设计 §4.12）。
- 主键：`char(26)` ULID（设计 §4.1）。
- 外键：设计 §4.12.2 要求以限制删除为主，任务不删除；B 表对 C 的 `user`/`guide` 是否建物理外键需与 C 的迁移顺序统一（建议建外键并禁止级联删除；若跨模块不建外键，则应用层校验）。
- 唯一约束（设计 §4.12.2）：
  - `task_member(task_id, user_id, role)`；
  - `annotation_slot(task_id, doc_id, stage, author_id)`；
  - `document_stage(task_id, doc_id, stage)`；
  - 同一 `adjudication_version(doc_id, stage)` 同时只允许一个进行中裁定（MySQL 8 需生成列/条件更新等兼容实现，第 7 节）。
- 迁移分组（实际版本号在 C 的 user/guide 迁移之后按合并顺序分配）：
  1. 任务/文书：`task`、`task_member`、`document`、`document_stage`（如采纳，加 `document_import`）；
  2. 标注：`cutting_version`、`cutting_unit`、`annotation_version`、`annotation_slot`、`element`、`relation`（如采纳，加 `annotation_draft`）；
  3. 裁定：`adjudication_version`、`source_mapping`、`comment`；
  4. 导出：`export_record`；
  5. 公共（如采纳）：幂等记录/审计表。
- 阶段 0 只出草案；迁移脚本随各 Spec 的实现 PR 提交，需在测试库验证可回放（`CLAUDE.md`）。

## 5. 接口清单

### 5.1 通用约定

- 路径相对于 `/api`（`server.servlet.context-path`），OpenAPI `servers` 已声明 `/api`。
- 认证：`Authorization: Bearer <JWT>`；未认证 `401 UNAUTHENTICATED`，无权限 `403 FORBIDDEN`。
- 错误体：`{ "code": "...", "message": "...", "details": ... }`（`details` 可空）；不返回堆栈、SQL、服务器路径。
- 业务失败：资源不存在 `404 NOT_FOUND`；状态冲突 `409`（阶段锁定/不匹配/已确认等）；输入或业务校验失败 `422 VALIDATION_FAILED`；切割一致率未达标 `422 CONSISTENCY_NOT_QUALIFIED`。
- 分页：`page`（从 1 开始）、`pageSize`，响应 `{items,total,page,pageSize}`。
- 时间：ISO 8601 UTC；ID：ULID 字符串。
- 所有写操作携带 `requestId`，服务端 5 分钟内去重（设计 §4.1）；重复请求返回首次成功结果。具体放 JSON body 还是 header 在契约中统一；文件上传接口至少需支持表单字段。
- 文本偏移：沿用“文书全文的字符偏移”（架构 §2.6）；建议在契约中约定 0-based、`[start,end)`，编码单位为 UTF-16 code unit（Java/JS 一致），待契约评审确认。
- 权限以服务端为准；普通用户只能访问本人参与的任务；管理员只能访问任务元数据/导出记录元数据，不能访问内容或下载产物。
- 写操作都需要事务；确认、开始裁定等使用条件更新与唯一约束防并发（设计 §4.4.3、§6.3）。

设计附录 A 中的错误码示例还包含：

| HTTP | code | 说明 |
| --- | --- | --- |
| 409 | `ALREADY_CONFIRMED` | 已确认后重复确认（响应带回原 `adjudicationVersionId`） |
| 409 | `STAGE_LOCKED` / `STAGE_MISMATCH` | 阶段锁定/不匹配（Specs 006/010/011） |
| 409 | `TASK_NOT_COMPLETED` | 任务未完成时查看结果/导出（Spec 012） |
| 422 | `CONSISTENCY_NOT_QUALIFIED` | 切割一致率未严格超过 80%（设计示例也含 `minConsistency`） |

Spec 010/011 还提到部分 409 场景（无待裁定提交、重复开始/取消/打回等）未给出错误码，契约评审需补齐并保持统一。

### 5.2 004 创建任务

| 方法/路径 | 权限 | 说明 |
| --- | --- | --- |
| `GET /users/assignable` | 普通用户 | 可分配人员候选与专家资格；搜索名称/账号；排除管理员 |
| `POST /documents/import` | 普通用户 | 上传 txt/docx/pdf 并返回抽取全文；文本框录入的全文直接进入提取/创建流程；支持自定义文档命名（需求 TSK-12） |
| `POST /documents/extract-reasoning` | 普通用户 | 按普通/指导性/参考案例提取裁判理由范围，返回可编辑结果与警告 |
| `POST /tasks` | 普通用户 | 原子创建任务、成员、文书、初始阶段状态 |

要点：

- 创建者取当前登录用户；管理员 `403`，未登录 `401`。
- 校验：任务名称、有效指南、至少 1 份文书、至少 2 名不同标注员、恰好 1 名裁定者、专家可选；所有成员为存在普通用户；管理员不能作为成员；专家必须有 `expert` 权限位；裁定者兼标注员时成功并返回提示。
- 裁判理由范围必须满足起止偏移在全文范围内、起点小于终点、文本非空；否则 `422`，不创建任务。
- 成功创建后每份文书进入切割阶段（本稿：只创建切割阶段行，其余阶段行按第 1.2 节推进时创建）；原子事务，失败不留下任务，不标记指南已使用。
- 文件类型/损坏/空全文返回 `422`（Spec 004 AC-02）；文件大小/格式限制沿用现有配置或契约约定；扫描版 PDF 若没有可抽取文本层，按抽取失败处理，本批不做 OCR（需求 TSK-12 只要求文本抽取，需确认）。

### 5.3 005 我的任务与管理员任务管理

| 方法/路径 | 权限 | 说明 |
| --- | --- | --- |
| `GET /tasks/mine` | 普通用户 | 只返回本人参与（含创建）的任务；返回角色、按角色的细分状态、阶段信息与入口可用性 |
| `GET /tasks` | 系统管理员 | 全部任务元数据与导出/冻结记录摘要；不返回内容 |

要点：

- 普通用户调用 `GET /tasks` 返回 403；管理员调用 `GET /tasks/mine` 返回 403；匿名 401。
- 支持任务名称子串筛选、分页；排序按创建时间倒序，时间相同按任务 ID 稳定排序（Spec 005 BR-04）。
- 管理员列表字段按需求 TSK-17：任务名称、创建者、标注员、裁定者、专家、任务状态、创建时间、导出/冻结记录；不提供内容查看、结果导出或下载入口。
- `GET /tasks/mine` 需返回：我的角色（可能多个）、任务基础信息、按文书的阶段状态、当前可执行入口（标注/裁定/查看批注/查看结果/导出）以及不可用原因；打回状态下显示“已打回（待重新标注）”并给批注入口；专家移交后该阶段出现在专家待办；任务完成后结果/导出入口可用。批注入口如何提供 `adjudicationId` 见 5.9。
- 不提供 `DELETE /tasks/{id}`、任务人员/文书/指南修改操作。

### 5.4 006–009 标注（三阶段共用）

| 方法/路径 | 权限 | 说明 |
| --- | --- | --- |
| `GET /annotations/{taskId}/{docId}/{stage}/mine` | 该阶段标注员 | 读取本人当前有效版本、草稿、文书/裁判理由、阶段状态与锁定、布局 |
| `PUT /annotations/{taskId}/{docId}/{stage}/draft` | 该阶段标注员 | 保存本人草稿（覆盖；请求带 `requestId`） |
| `POST /annotations/{taskId}/{docId}/{stage}/submit` | 该阶段标注员 | 提交本阶段结果，生成新版本并推进状态（请求带 `requestId`） |

- `stage` 取值 `cutting` / `element` / `relation`；007、008、009 不新增独立 HTTP 操作，阶段特有内容在请求/响应 Schema 中区分。
- **切割**：提交切割单元列表；服务端按裁判理由范围做无损校验（丢字、重叠、遗漏、越界、空单元、错序返回 422），通过后追加 `cutting_version` 并更新 `annotation_slot`。
- **要素**：提交要素标签；按统一要素/切割 1:1、标签与 GM/SM 子类型校验；不能增删要素或改边界。
- **关系**：提交关系与布局；校验 S/A/M 二元、J/I 多元、方向、重复操作数、引用完整性/无环；关系可引用同版本已有关系；布局只随版本保存，不反向改关系。
- 只有本任务该文书该阶段标注员可读写；管理员、裁定者、专家、其他标注员 403；`adjudicating` 时保存/提交 409 STAGE_LOCKED；不在当前阶段/已完成 409 STAGE_MISMATCH。
- 全部标注员有当前有效提交后进入 `pending_adjudication`；`pending_adjudication` 仍允许重提，直到开始裁定；同一 `requestId` 不产生第二版本；并发提交不丢版本、阶段只推进一次。
- 设计 v1.3 §4.5.2 的服务签名（如 `submitCutting(String versionId, ...)`）与 Spec 006 的新提交路径并存；契约评审需明确请求中是否/如何传版本 ID，本清单采用 Spec 006 的路径与语义。

### 5.5 010 拼装裁定与确认

| 方法/路径 | 权限 | 说明 |
| --- | --- | --- |
| `GET /adjudications/pending` | 当前阶段有裁定权者 | 按 `taskId`/`docId`/`stage` 查看待裁定提交、提交时间、一致率、差异 |
| `POST /adjudications/start` | 当前阶段有裁定权者 | 开始裁定、锁定阶段、创建草稿；可指定基底 |
| `GET /adjudications/{id}` | 当前阶段有裁定权者 | 读取草稿、版本、差异与预览 |
| `PUT /adjudications/{id}/draft` | 当前阶段有裁定权者 | 保存拼装草稿（选择与手动编辑） |
| `POST /adjudications/{id}/confirm` | 当前阶段有裁定权者 | 确认采纳，生成 confirmed 版本与来源映射，推进阶段 |

要点：

- 有裁定权者：任务指定裁定者；移交后为该阶段任务配置的专家。非参与者/普通标注员/未移交专家 403；未认证 401。
- 开始裁定要求阶段 `pending_adjudication` 且有合法提交；成功后锁定为 `adjudicating` 并创建草稿；重复/并发开始只有一个成功。
- 基底：切割默认一致率最高的一份；要素/关系默认最近提交的一份；可显式切换；支持整份采纳、全部一致一键确认；差异对齐使用规范化表达式。
- 一致率：切割两两边界 F1 最小值严格 >0.80；要素/关系平均一致率仅供参考；只有一份提交时仍可裁定；无提交/状态不符的 409 错误码待补。
- 确认事务内：校验切割门槛（如适用）与阶段完整规则；新增 confirmed 的 `adjudication_version`（含快照）、写 `source_mapping`、将来源提交版本标 `adopted/rejected`、推进 `document_stage`；必要时更新 `task.status=completed`；失败整体回滚。
- 成功响应参考设计 §4.6.7：`{"code":"CONFIRMED","adjudicationVersionId":"...","nextStage":"ELEMENT|RELATION|COMPLETED","confirmedAt":"..."}`（具体 `nextStage` 关系裁定完成时的取值在契约中定）；失败码包括 `FORBIDDEN/ NOT_FOUND/ ALREADY_CONFIRMED/ CONSISTENCY_NOT_QUALIFIED/ VALIDATION_FAILED`，HTTP 对应 403/404/409/422。
- 确认后不能编辑、取消或打回；重复确认返回 `ALREADY_CONFIRMED` 并带回原 confirmed 版本 ID。

### 5.6 011 打回、取消与专家移交

| 方法/路径 | 权限 | 说明 |
| --- | --- | --- |
| `POST /adjudications/{id}/reject` | 当前阶段有裁定权者 | 全部打回，可附整份/差异项/要素批注；阶段回 `annotating` |
| `GET /adjudications/{id}/comments` | 当前裁定权者、被打回的标注员 | 读取该次裁定批注 |
| `POST /adjudications/{id}/cancel` | 当前阶段有裁定权者 | 确认前取消；解锁、草稿作废、记录操作 |
| `POST /adjudications/{id}/transfer` | 当前阶段有裁定权且不是专家者 | 把当前阶段裁定权移交给任务配置的专家 |

要点：

- 仅 `adjudicating` 且未确认时执行；并发打回/取消/确认/移交只允许一个成功，其余 409；非法批注目标/文本 422；无权 403。
- 打回：阶段回 `annotating`、解锁、草稿作废；批注（可选）保存于 `comment`；标注员重新提交后批注仍可查、不阻断提交；次数不限；提交版本保留。
- 取消：不产生批注；阶段回 `annotating`、草稿作废、操作记录；已确认后取消 409 `ALREADY_CONFIRMED`。
- 专家移交：要求任务配置专家、阶段 `adjudicating`、目标为该任务专家、执行者为当前裁定者；移交后原裁定者对该阶段写操作 403，专家不能再次移交；专家确认或打回后完成本次裁定，阶段结束/恢复原流程；记录移交对象/时间。
- 提交打回批注的目标类型依设计为 `version`/`diffItem`/`element`；切割阶段的对象映射在实现/契约中明确。批注创建不单独提供 POST 接口（Spec 011 将原设计的 `POST /comments` 合并进 reject）。

### 5.7 012 结果查看与导出

| 方法/路径 | 权限 | 说明 |
| --- | --- | --- |
| `GET /tasks/{taskId}/result` | 任务参与者 | 查看最终结果：最终 confirmed 裁定版本快照、来源映射、指南版本信息 |
| `POST /tasks/{taskId}/exports` | 任务参与者 | 发起导出（异步）；请求带 `requestId` |
| `GET /exports/{id}` | 任务参与者（管理员仅经 005 看元数据摘要） | 查询导出进度/状态/记录摘要 |
| `GET /exports/{id}/download` | 任务参与者 | 下载已完成产物；管理员不可下载 |

要点：

- 仅任务完成（关系裁定确认且全部文书完成）后可查看结果/导出，否则 409 `TASK_NOT_COMPLETED`；非参与者 403；管理员请求内容/导出/下载 403；匿名 401。
- 结果与导出始终基于最终 confirmed 关系裁定版本，不包含他人草稿/未采纳提交/裁定草稿；结果内容包含指南版本与来源映射。
- 支持 `PNG`/`JPG`/`SVG`/`XLSX`/`JSON`；不支持 XML/CSV（422）；多图/多文件以压缩包返回；文件名可自定义（非法字符按契约处理）。
- 异步：`export_record` 写入后立即返回（建议 202 或按契约定 200），进程内队列执行并更新进度；完成可下载；失败可重新发起；同一 `requestId` 不重复导出。
- 导出内容：见设计 §4.8.2 与需求 EXP-03/EXP-04；图示由 A 的前端使用 X6 渲染并上传；服务端只负责接收、打包、记录、下载，不重绘（设计 §4.7.3）。**需要补充“前端渲染产物上传”的契约接口/字段，见第 7 节。**
- 管理员通过 005 的任务管理看导出记录元数据摘要；不能获取文件内容、下载地址或导出结果。
- 导出后只读提示与冻结；任务/记录不删除（Spec 012）。

### 5.8 设计 v1.3 附录 A 与当前 Spec 接口的差异（待同步修订设计文档）

| 项 | 设计 v1.3 附录 A / 相关章节 | 当前 Specs 004–012 | 本稿采用 |
| --- | --- | --- | --- |
| 标注提交 | `POST /annotations/{id}/submit`（§4.5.2 服务签名为 `submitCutting(versionId, ...)`） | Spec 006：`POST /annotations/{taskId}/{docId}/{stage}/submit` | Spec 006 路径/语义；设计服务签名需适配 |
| 批注接口 | `GET/POST /adjudications/{id}/comments` | Spec 011：`GET /adjudications/{id}/comments`；批注创建并入 `POST .../reject` | Spec 011 |
| 待裁定列表 | 附录 A 未列 `GET /adjudications/pending` | Spec 010 增加 | Spec 010 |
| 结果查看 | 需求/设计未列完整结果接口 | Spec 012 增加 `GET /tasks/{taskId}/result` | Spec 012 |
| 导出下载 | 附录 A 无下载 operation | Spec 012 增加 `GET /exports/{id}/download` | Spec 012 |
| 任务详情 | 附录 A 有 `GET /tasks/{id}`（参与者/管理员元数据） | Spec 005 明确不提供任务详情页；无此 operation | 本批不纳入 |
| 指南接口 | 设计有 `GET/POST /guides`、`GET /guides/{id}` 等简写 | Spec 003 的 extract/publish 等完整接口 | 以 Spec 003（C）为准 |
| 专家/批注待办 | 设计未细化 005 字段 | Spec 005/011 要求打回批注入口、专家待办 | 005/011 契约定稿时补字段 |

另：设计 §4.6.8 示例使用的 `ADJ-204` 是 confirmed 的 `adjudication_version` ID；本稿沿用。设计 §4.2.6 中“取消→待裁定”与需求 ADJ-54/Spec 011 不一致，按需求修订。

### 5.9 B 依赖的 C 侧接口

| 接口/能力 | 提供方 | B 的用途 |
| --- | --- | --- |
| `POST /auth/register`、`POST /auth/login`、`POST /auth/logout`、JWT 解析与当前用户 | C（001） | B 所有接口的认证上下文与用户角色判断 |
| 用户查询/权限位（`GET /users`、`PATCH /users/{id}/tags`）；`GET /users/assignable` 的实现归属待定 | C（002/004） | 004 人员候选、专家资格、任务成员校验 |
| `GET /guides`、`GET /guides/{id}`；指南“标记已使用”的应用服务入口 | C（003） | 004 选指南；任务创建事务内标记已使用 |
| 共享领域规则接口 | B 提供、C 调用 | 014–016 判分复用标签/关系/一致率规则 |
| 教学作业/提交/统计 | C（014–016） | 不进入 B 模块 |

### 5.10 接口待补/需评审事项

1. 批注入口：`GET /adjudications/{id}/comments` 需要裁定记录 ID；`GET /tasks/mine` 需返回可定位的最新打回/批注入口，或提供按 task/doc/stage 查询批注的接口（需与 A/C 定）。
2. 专家待办：`GET /tasks/mine` 如何展示专家在移交后应处理的阶段及其字段。
3. 006 提交请求：设计服务签名接受 `versionId`，Spec 路径/请求未定义版本 ID 的传递方式；契约评审需明确“提交即生成新版本”的请求载荷。
4. 所有写操作 `requestId` 的传递位置、幂等响应重放格式、窗口起算与存储方式。
5. 012：前端渲染后的图示文件如何上传（新增上传接口或在导出请求中 multipart）；JPG 如何由前端生成；导出任务创建的成功状态码（200/202）。
6. 004 导入临时文件的保存与消费方式；`/users/assignable` 由 B 还是 C 实现；用户主键/账号/显示名称口径。
7. 006 提交成功后草稿保留/清空策略；批注对重新提交后的可见期。
8. 010 无提交/重复开始等 409 场景错误码；011 非法目标/重复操作错误码。

## 6. 页面接线与共享规则

### 6.1 页面接线计划（B 负责 004/005/012）

| 页面 | B 接线内容 | 依赖 A | 验收关注 |
| --- | --- | --- | --- |
| 004 创建任务 | 五步向导：选择指南、导入/粘贴文书、裁判理由提取与编辑、人员选择、创建；调 `GET /guides`、`POST /documents/import`、`POST /documents/extract-reasoning`、`GET /users/assignable`、`POST /tasks` | 004 UI 模板、现有 auth store、公共壳 | 每步校验、加载/空/错误/提交中、失败保留输入、键盘、1440/1280；页面接线按 B 负责 |
| 005 我的任务/管理员任务管理 | 我的任务列表（角色/细分状态/入口置灰/批注/结果）、管理员元数据列表；筛选分页、无删除/内容入口 | 005 UI 模板、公共壳、路由守卫 | 权限隔离、四态、无编辑/删除入口；管理员不显示内容和下载 |
| 012 结果查看与导出 | 结果页最终数据展示、导出请求、进度、导出记录、下载；图示由 A 的 DiagramView 渲染后上传 | 012 UI 模板、013 图示组件 | 完成后/参与者可用、异步进度/失败重试、管理员不可见内容、导出后只读提示 |

共同前提：

- A 的 001 auth store（内存 token、账号信息）和路由守卫是所有页面的入口；B 不另建登录态。
- UI 设计、设计系统、公共组件由 A 维护；B 只做页面功能接线，不改主题/全局规范。
- 004/005/012 的 UI 模板尚未在仓库中，需 A 确认交付时间；在此期间 B 先推进接口与契约。
- 006–011 工作台前端、013 图示前端由 A 负责；B 提供接口与数据字段，联调时支持。
- 页面测试使用 Vitest + Vue Test Utils，覆盖交互/状态；视觉走查由 A 组织。

### 6.2 共享规则接口（B 维护、C 复用）

设计 v1.3 明确的领域构件：`TagCatalog`、`RelationExpr`、`CuttingConsistency`、`AnnotationConsistency`、`DiffAligner`、`AssemblyBuilder`。B 应提供稳定的应用/领域接口给 C 的 `HomeworkScorer` 使用，至少覆盖：

- 要素标签/子类型校验与叶子标签集合；
- 关系表达式渲染、元数/方向校验、规范化；
- 要素一致率、关系 Jaccard、切割边界 F1（如教学需要）；
- 差异对齐/拼装的辅助（如教学需要）。

共享 JSON 测试向量（架构 §2.9）由 B 维护；前端 TS 镜像与 C 的教学判分均应消费同一组用例。具体接口形态（直接调用 `annotation` 领域服务还是新增跨模块门面）由 B/C 先对齐再实现，不在本稿擅自定案。

### 6.3 权限与可见性检查点

- 任务成员检查：`task_member` 中角色 + `task.creator_id`；专家只有移交后对相应阶段的裁定权；管理员不参与任务。
- 任务列表按参与关系过滤而不是前端过滤；`GET /tasks` 仅管理员；无任务删除/调整接口。
- 结果/导出只对参与者、任务完成后开放；管理员不可查看内容/下载；非参与者 403。
- 阶段状态与锁定服务端强制；前端隐藏/置灰不代替后端校验。
- 响应最小字段：不返回密码、权限位以外的敏感信息；不返回存储路径。

## 7. 待 A/C 确认的问题（阶段 0 评审）

以下问题目前没有在需求 v1.1 与设计 v1.3 中形成唯一、可执行的结论。本稿已按第 1.2 节默认口径填写，用于评审；如 A/C 结论不同，需同步修订本文和设计文档。

**数据/状态模型**

1. **阶段行创建**：创建任务时是否为每份文书仅建切割阶段一条 `document_stage`，下一阶段在确认时插入？（设计枚举无 `not_started`；本稿建议只建当前阶段。）
2. **最终快照的承载**：设计要求 confirmed `adjudication_version` 保存“完整快照”，但表清单未给出字段；本稿建议新增 `snapshot_json`。是否采用 JSON 快照，还是规范化最终快照表？`source_mapping` 的 `object_ref`/`source_ref` 编码规则需明确。
3. **草稿记录与 confirmed 记录的关系**：设计 §4.6.7 示例为“草稿 ADJ-101 → 新增 confirmed ADJ-204”，但未规定 ADJ-101 在确认后的状态/是否仍为 draft；重复确认如何定位原 confirmed ID；是否需要 `source_draft_id` 等关联字段。
4. **`annotation_version.status` 的 `draft`**：设计附录 B 含该值，但需求/ Spec 要求草稿不进入版本历史；是否确认版本表不使用 `draft`，草稿独立存储。
5. **`relation.kind` 与要素引用**：设计 §4.12 列 `relation.kind`、§4.2.3 用 `unitIds`；需求/架构要求关系类型名由最外层运算符推导、要素与切割单元 1:1。请确认本稿的“kind 存运算符码”“要素单值引用”处理，或给出设计统一口径。
6. **同一裁定唯一性**：设计 §4.12.2 要求“部分唯一索引”约束进行中裁定；MySQL 8 的实现方式（生成列唯一/条件更新/其他）需 DBA/后端评审确定。
7. **测试草稿与批注**：提交成功后草稿保留/清除；批注对提交后的可见期；两处均需契约明确。

**接口/契约**

8. **接口基准**：本稿接口清单采用 Specs 004–012；设计 v1.3 附录 A 的旧路径（提交、批注 POST、任务详情等）如何同步修订？请 A（契约负责人）确认评审/更新方式。
9. **`GET /users/assignable` 的归属**：列在 Spec 004 的 Contract 中，但数据属于 C 的 user 模块；由 B Controller 调用 C 服务还是 C 实现，请确认。
10. **指南标记已使用**：需与任务创建同一事务；请 C 提供/确认应用服务入口与并发处理（指南不得并发改删）。
11. **批注/专家入口**：`GET /tasks/mine` 返回哪些字段以提供批注入口和专家待办；`GET /adjudications/{id}/comments` 的 `{id}` 如何取得。
12. **`requestId`**：是否强制所有写操作、传 body 还是 header、幂等存储位置与响应重放格式。
13. **012 图示上传**：设计 §4.7.3 说前端 X6 生成 PNG/SVG 上传；Spec 012 未定义上传接口/字段；JPG 如何生成；`POST /tasks/{taskId}/exports` 是否 multipart 或需新增上传 operation。
14. **设计附录 A 的 `GET /tasks/{id}`**：是否保留；本稿按 Spec 005 不纳入。

**资料/协作**

15. **用户字段**：设计 `user` 表仅有 `id/system_role/teaching_tags`，需求/001/002/004 需要“用户 ID、名称、登录账号/显示名称”的口径；现有 001 契约把 `AuthUser.id` 描述为登录用户名；设计约定主键为 ULID。需 C 明确用户主键、账号、名称，以及人员候选接口字段。
16. **页面接线**：启动会是否确认 004/005/012 页面接线由 B 负责？A 的 004/005/012 UI 模板何时交付？
17. **依赖/环境**：Word/PDF 文本抽取库、Excel 生成库（XLSX）、图示上传/存储的依赖需项目组评审；阶段 0 文档不引入新依赖。当前本机无 JDK/Maven、Docker daemon 未运行，B 的模块骨架尚未做编译验证。

## 8. 阶段 0 后续动作

1. A、C 评审本稿，逐项确认第 7 节；评审后用修订版设计文档与契约同步。
2. B 将本稿与模块骨架放入仓库分支、提交 PR（按团队分支/PR 流程；本稿不自行推送远端）。
3. 需求/设计/指南现已齐备，阶段 0 资料收集无缺口；后续以**项目组确认 Spec 004**为起点，按 `CLAUDE.md` 编写 `plans/004-task-creation.md`、契约草案与 TDD 测试。
4. 按 004 → 005 → 006 → 007–009 → 010–011 → 012 的依赖顺序推进；每份 Spec 单独分支/PR/日志/验收证据。
5. 环境就绪后（JDK 17、Maven、Node/pnpm、MySQL/Docker）先编译模块骨架，再开始 004。

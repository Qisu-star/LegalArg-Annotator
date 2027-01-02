# 阶段 3 B｜008–012 标注、裁定与导出后端及 012 页面接线

- 日期：2027-01-02
- 负责人 / Agent：B / DeepSeek Harness
- 分支：`feat/stage3-b-annotation-adjudication-export`（基于 `main` `e777364`；PR #22 已合并（`f824c56`），PR #23 已合并（`d69284a`））；A 的 008–013 UI 由 PR #24 合入（`68d106b`）；合并后 B 追加证据分支 `feat/stage3-b-post-merge-evidence`（PR 见评审：<https://github.com/Qisu-star/LegalArg-Annotator/pull/22>、<https://github.com/Qisu-star/LegalArg-Annotator/pull/23>）
- 关联 Spec：008、009、010、011、012；配合 013 的布局/导出数据
- 依据：Specs 006–012、阶段 0 模块设计、`plans/2026-12-31-b-008-012-prep.md`、C 的阶段 3 实现与共享规则、开发工作文档阶段 3
- 状态：B 后端与 012 页面实现已随 PR #22/#23 合并；A 的 008–011 工作台、013 图示与 012 自动图示导出随 PR #24 合入并完成 A 终验，Spec 008–016 已于 2027-01-02 标记已验收；B 追加合并后验证/规格同步等待本次 PR 评审，C 的 014/015 测试尚未消费共享向量

## 1. 起点

- 起点 `main` 为 `e777364`，包含 C 的 014–016 教学实现（V6）与共享 `common/annotation` 规则；A 的教学 UI 模板已合入；008–011 工作台 UI 与 013 图示当时尚未在 `main`，后来由 A 的 PR #24 补齐并通过终验。
- Spec 008–012 当时为“草案”；B 先按 Spec 实现并回填真实验证证据，A 最终验收后 Spec 008–016 已更新为已验收（2027-01-02）。
- 现有 `annotation` 模块只实现 cutting；阶段 1 预留的 `AnnotationStage` enum 已包含 element/relation，但请求/响应只有 cutting 结构。
- 最新迁移为 V6（教学）；B 的新迁移从 V7 开始，需要与后续 A/C 分支协调编号。
- 共享规则复核结论（C 的 PR #21，已合并）：
  - `AnnotationTagCatalog` 的 10 个一级标签、GM/SM 子类型与指南声明范围裁剪口径符合 008/009；008/009 直接复用，不再写第二套。
  - `AnnotationRelationRules` 的 S/A/M 元数、J/I 多元、方向保留、操作数去重、仅引用先前关系、原序/规范化表达式分离符合 009 BR-02–BR-04；直接复用并在 009 API/裁定中使用。
  - `PrecutBoundaryDeriver` 与 007 前端预切口径一致；B 后端暂不新增使用点，保留供后续 013/012 使用。
  - 规则实现与归属不变；已补 `testdata/annotation/shared-rules.json` 共享向量（后端 4 项、前端 2 项测试消费），C 的 014/015 测试待接入同一向量。如发现 008/009 验收需要补充，先更新计划并在 PR 中说明。
- 与 A/C 的接口依赖：
  - A 的 008–011 工作台 UI 已通过 PR #24 补齐并冻结；B 的接口与 005 入口数据已接入 A 页面。
  - 012 页面接线由 A 在最终验收中将 013 `ArgumentDiagram` 接入 B 的 `TaskResultView`，图片导出改为自动渲染当前最终版本后上传；不再保留手工上传桥接。
  - C 的 teaching 模块已把公共规则放在 `common/annotation`，B 直接复用；不访问 teaching 的作业/提交表。

## 2. 契约设计（待实现）

### 2.1 006–009 通用标注操作

- 沿用 `GET /annotations/{taskId}/{docId}/{stage}/mine`、`PUT .../draft`、`POST .../submit`。
- 保留现有 cutting schema，新增 element/relation 所需的请求/响应 Schema，使同一 operation 按 `stage` 区分：
  - GET 响应：`AnnotationMineResponse`（cutting，保持兼容） / `ElementAnnotationMineResponse` / `RelationAnnotationMineResponse`，operation 响应为带 `stage` 的 `oneOf`；
  - PUT 请求/响应：`CuttingDraftRequest/AnnotationDraftView` 与 `ElementDraftRequest/ElementDraftView`、`RelationDraftRequest/RelationDraftView`；
  - POST 请求：`CuttingSubmitRequest`、`ElementSubmitRequest`、`RelationSubmitRequest`，响应沿用 `AnnotationSubmitResponse`；
  - 现有 cutting 的生成类型和页面通过前端 `api/annotations.ts` 做窄化适配，接口行为不变。
- 要素阶段：
  - 统一切割快照中的每个切割单元提供只读 `key`（= 统一切割单元对象 ID）、`seq`、`start`、`end`；element 以 key 为稳定标识，UI 显示 P1、P2…；
  - 草稿/版本保存 `elements: [{key, primaryTag, subType}]`，key 必须恰好来自统一切割快照；不允许新增/删除要素或修改边界；提交需全部要素有合法标签，GM/SM 必须有对应子类型；
  - 一级标签改用其他类型时服务端清除不再适用的 subType；保存草稿时仍需拒绝未知标签、错误子类型组合。
- 关系阶段：
  - 服务端经端口读取已确认统一要素版本，作为只读 elements（key/seq/start/end/primaryTag/subType）；响应同时附带关系列表和布局；
  - relation 使用 `{key, kind, operands}`，操作数 `{kind: element|relation, key}`；关系 key 由客户端在版本内提供并保持稳定，服务端校验唯一性；
  - 校验/规范化复用 `AnnotationRelationRules`；关系只能引用固定要素集合或本条之前的关系；版本保存 `layout`（JSON 对象，随版本返回，服务端不解释图形）；
  - 草稿可暂不完整但必须无 dangling/非法结构；提交须全部关系合法。
- 阶段状态/幂等/提交后推进沿用 006/007 的阶段行锁与 `requestId` 语义。服务端对阶段特有字段严格区分，拒绝跨阶段字段。

### 2.2 010/011 裁定、打回、取消与移交

操作沿用 Spec 010/011：

- `GET /adjudications/pending`、`POST /adjudications/start`、`GET /adjudications/{id}`、`PUT /adjudications/{id}/draft`、`POST /adjudications/{id}/confirm`；
- `POST /adjudications/{id}/reject`、`GET /adjudications/{id}/comments`、`POST /adjudications/{id}/cancel`、`POST /adjudications/{id}/transfer`。

实现口径（提交 PR 供评审）：

- **一次裁定一条记录**：`start` 创建 `status=draft` 的裁定记录；`confirm` 将同一记录转为 `confirmed` 并保存快照；`reject`/`cancel` 转为 `rejected`/`cancelled`；新一次裁定新建记录。这样 `adjudicationId` 与确认后的 `adjudicationVersionId` 相同。阶段 0 设计当时把“草稿与最终版本是否分两条”列为待确认项；本实现选择单记录并在验证记录/PR 中显式标注。若 A/团队坚持拆分为两条，需在契约确认阶段调整。
- 记录包含 `taskId/docId/stage/baseVersionId/status/adjudicatorId/transferredExpertId/startedAt/finishedAt`、可空 `snapshotJson`、草稿结果与选择/编辑 JSON。
- `pending` 返回当前有效提交（按作者/提交时间）、两两一致率与差异项；开始时的基底默认规则：
  - cutting：所有参与版本两两边界 F1 的平均值最高者；平局或只有一个版本时取最近提交；支持显式指定当前有效提交中的版本；
  - element/relation：最近提交。
- 一致率：
  - cutting：两两边界的 F1（边界集合包含裁判理由起止点）取最小值；有效提交少于 2 份不计算门槛；确认门槛严格 `> 0.80`；
  - element：按要素 key 对齐、一级+二级标签完全一致占比；relation：规范化表达式集合 Jaccard；两者取两两平均，仅作参考、无硬门槛。
- 拼装草稿请求包含 `result`（当前阶段的完整/草稿最终内容）、可选 `selections` 与 `edits`（结构化保存以供恢复/审计）；服务端对 `result` 做该阶段校验，确认时使用最后一次保存的 `result` 重新做严格校验。差异项由服务端生成，逐项选择/手工拼装在前端完成；**服务端不信任前端给出的来源映射**，按最终对象与基底/其他提交的对象匹配自动推导来源（基底优先）。该契约选择在 PR 中请 A 评审。
- 确认时事务内：校验阶段完整性与切割门槛；生成/更新 confirmed 记录与完整快照；写入全部对象的来源映射（切割确认后为切割单元，要素确认后含切割单元+要素，关系确认后含三阶段对象；前一阶段的来源映射随快照继承）；更新来源提交的 `adopted/rejected`；把当前 stage 标 completed 并建立下一阶段行（cutting→element→relation；relation 完成后若所有文书的 relation 均完成则 task completed）；任一步失败回滚。
- 来源类型：`inherited`（与基底对象一致）、`version`（与其他提交对象一致，带 sourceVersionId）、`adjudicator`（手工编辑）；逐对象确定。
- 权限：开始/确认/打回/取消/移交由当前裁定权人执行；移交后原裁定者写操作 403、专家不能再次移交、专家 confirm/reject 结束后恢复原流程；未移交专家、标注员、管理员 403；任务不存在/文书不存在/阶段不匹配按契约；拒绝/取消只能 adjudicating；确认后写操作 `409 ALREADY_CONFIRMED`。
- 打回：仅全部打回；可在 reject 请求内提交 `version`/`diffItem`/`element`/`relation` 批注；批注目标必须属于本次裁定对象；成功后阶段回 `annotating`、解锁、草稿作废、版本保留。取消无批注。批注保留供被打回标注员重新提交后查询。
- 010 开始/确认使用 `requestId` 幂等；其他写操作靠状态机/行锁。011 并发通过阶段行锁/条件更新，操作失败不改状态。
- 幂等实现计划：把 `request_idempotency` 的实体/仓储从 annotation 侧复用为公共能力（迁到 `common` 下并由各模块通过公共应用服务调用），避免 adjudication/export 跨模块访问 annotation Repository。若迁移风险大，则保持表名/行为，仅移动 Java 归属并同步测试。

### 2.3 012 结果与导出

- 接口：`GET /tasks/{taskId}/result`、`POST /tasks/{taskId}/exports`、`GET /exports/{id}`、`GET /exports/{id}/download`、`POST /tasks/{taskId}/exports/diagram-assets`。
- 结果/导出仅任务参与者（creator/annotator/adjudicator/expert）且任务完成；管理员 403；未完成 409 `TASK_NOT_COMPLETED`；未认证 401。结果读取最终 confirmed relation 快照，不暴露其他提交/草稿。
- 导出格式 PNG/JPG/SVG/XLSX/JSON；图片由前端渲染后上传（服务端只校验/暂存/打包），数据文件由服务端从最终快照生成；多文件 ZIP；图示单张或文书全部子图；文件名安全处理。
- `export_record` 持久化导出人、时间、格式、文件名、指南版本、状态、进度、产物路径；进程内线程池异步执行；失败可重新发起。`diagram_asset` 暂存 30 分钟有效、同任务/格式/参与者一次性消费。
- 导出记录/管理员摘要：`GET /tasks` 的 `exports` 从 export 模块读取元数据（经端口/应用服务，不直接跨模块访问 Repository）；管理员看不到文件内容和下载地址。
- 012 页面最后按 A 的结果/导出 UI 模板接线：B 先完成 API、导出产物和只读结果页，A 在最终验收中将 `ArgumentDiagram` 接入并改为自动渲染上传；已不再保留手工上传桥接。
- 005 的 actions（打回批注入口、专家待办、查看结果/导出）在 010/011/012 完成后补；如需要 task 读取 adjudication/export 状态，使用端口/应用服务，不跨模块读 Repository。

## 3. 数据与迁移计划

- **V7**：`annotation_version`（element/relation 提交版本，layout_json）、`element`（version_id + element_key/切割单元 key + labels）、`relation`（version_id + relation_key + kind + operands_json + seq）。`annotation_slot` 继续指向提交版本 ID；切割仍用 `cutting_version/cutting_unit`。
- 重开轮次：在 `document_stage` 增加 `adjudication_round`，在 `annotation_slot` 增加 `submit_round`；打回/取消后 stage 回 `annotating` 并递增 round，标注员重新提交时写入当前 round；全部标注员当前 round 都有 slot 才再次进入 `pending_adjudication`（满足 011 BR-02/BR-03、BR-07 的重新提交要求）。
- **V8**：`adjudication_version`（一次裁定记录：基底、状态、结果/选择/编辑、快照、裁定者、移交/时间）、`source_mapping`、`comment`。
- **V9**：`export_record`、`diagram_asset`。
- 迁移版本号将在实现前再次检查 `main` 与 A/C 分支；如发现新迁移被占用则顺延。
- 统一快照 JSON 采用字段（暂定）：
  - cutting：`cuttingUnits: [{id, seq, start, end}]`
  - element：前述 + `elements: [{key, seq, start, end, primaryTag, subType}]`
  - relation：前述 + `relations: [{key, kind, operands}]` + `layout`
  - key 规则：切割对象 ID 为快照内稳定 ID；element key 使用切割对象 ID；relation key 为版本内唯一字符串。
- 数据库外键仅在模块内使用；跨模块只存 ID，不建跨模块物理外键（现有 V5 已有部分跨模块 FK，按既有迁移保持一致，不新增跨模块外键）。
- 迁移、实体、仓储仅放在 B 的模块；不修改 C 的 `homework/submission` 表。

## 4. 模块与端口

- `annotation`：cutting 保持现有实现；新增 `ElementAnnotationService`、`RelationAnnotationService`、DTO/实体/仓储、标注查询适配器。
- `adjudication`：新增服务、DTO、实体/仓储、差异/一致率/来源映射领域类；不访问 annotation Repository，通过公共查询端口读取提交版本。
- `export`：新增服务、DTO、实体/仓储、异步导出器；读取最终快照通过 adjudication 提供的公共端口；任务完成/参与者校验通过 task/adjudication 应用服务。
- 公共端口（放入 neutral/common 包，接口由各模块实现；避免 annotation↔adjudication 循环依赖）：
  - `AnnotationVersionQuery`：给定 doc/stage 返回当前各标注员有效提交内容与作者/时间（annotation 适配器实现）；
  - `ConfirmedStageVersionQuery`：给定 doc/stage 返回已确认快照（adjudication 适配器实现）；
  - `ExportSummaryQuery`：005 管理员摘要查询（export 适配器实现）；
  - 注意适配器只依赖仓储/序列化，不依赖对方应用服务，避免 Spring Bean 循环。
- `TaskStageGateway` 需扩展：裁定权/专家角色校验、阶段行锁与阶段状态推进、创建下一阶段行、关系确认后的任务完成、读取成员/阶段信息。所有阶段状态写操作仍由 task 模块负责。
- 复用 C 的 `AnnotationTagCatalog`/`AnnotationRelationRules`；新增 B 的 `CuttingConsistency`、`ElementConsistency`、`AnnotationDiffAligner`、`SourceMappingResolver` 等纯领域规则；通过 `testdata/annotation/shared-rules.json` 共享向量与 C 对齐。

## 5. TDD 与验收步骤

1. 契约先行：更新 `contracts/openapi.yaml`（新增 008–012 schemas/operations，版本升级），跑生成类型；先补 contract/JSON 测试（红）。
2. 领域测试先行：标签/子类型在 008 草稿与提交中的校验、关系校验/规范化与嵌套、切割/要素/关系一致率、差异、来源映射、基底默认与门槛边界（0.80/0.79/0.86、单提交）。
3. 后端服务/控制器测试：草稿/提交/锁定/requestId、要素读写隔离、关系依赖与布局、010 权限/状态/幂等/确认推进、011 打回/取消/移交/批注可见性、012 权限/格式/异步/文件内容/管理员隔离。
4. 真实 MySQL（临时库）+ Flyway V1–V9：跑关键 API 链路与并发检查；验证 008→010→009→010→011/012 的垂直流程。
5. 前端：B 完成 012 结果/导出页初始接线；A 在最终验收中接入 013 图示与自动渲染图片导出。合并后补/跑类型生成、Vitest、Vue 类型检查与构建；B 已更新 `api/annotations.ts` 的 union 窄化。
6. 文档：更新 Spec 008–012 验证映射/验收记录（仅真实实测项写“通过”）、计划结果与新建 B 日志；不修改 C 的记录。
7. 提交/推送分支并说明 PR；A 的 UI 已合入并完成终验，剩余 C 侧共享向量消费待后续处理。

## 6. 风险与待确认

- A 的 008–011 工作台 / 013 图示 / 012 自动渲染导出现已由 PR #24 合入并通过 A 终验；后续需关注契约 0.9.0 评审与 C 的共享向量消费。
- 单记录裁定（draft 与 confirmed 同一 ID）与阶段 0 的“新增 confirmed 记录”提案不同；需 A/团队确认。
- 切割 F1 以“边界集合（含起止点）”计算，以及默认基底的“平均 F1 最高、平局最近提交”口径需团队确认。
- 拼装结果由客户端提交完整结果、服务端校验并推导来源映射；逐项选择/手工编辑的 selections/edits 存为恢复/审计信息，不作为服务端拼装输入。需 A 确认 UI 契约。
- 012 图示上传要求前端有真实渲染，当前 A 的 013 尚未落地；先用构造图片验证上传/打包，最终图内容验收待 A。
- C 的 `AnnotationTagCatalog` 指南标签为扁平 string[] 的兼容口径，若 A 的 008/009 UI 需要标签层级，可能需要 C 扩结构化目录。
- 迁移版本冲突、模块循环依赖、跨模块查询端口归属需 A/C 评审。

## 7. 实现与验证结果（2027-01-02）

- 后端：V7（要素/关系标注、重开轮次）、V8（裁定/批注/来源映射）、V9（导出/图示上传）已落地；008/009 服务与端口、010/011 裁定/打回/取消/移交、012 结果/异步导出/图示上传、005 的批注/专家/结果入口数据与管理员导出摘要均已接入。`RequestIdempotency` 已迁至 `common`，`ApiException` 增加可选 `details`（用于 `ALREADY_CONFIRMED` 带回裁定版本标识）。
- 契约：`contracts/openapi.yaml` 升到 0.8.0，新增 010/011/012 operation、008/009 stage oneOf、`MyTaskAction.adjudicationId`，并生成 `frontend/src/api/schema.d.ts`。除 Spec 012 列出的 operation 外，补充了参与者用的 `GET /tasks/{taskId}/exports`（BR-06 记录查看）；该补充需团队评审。
- 012 页面：B 在缺少 A 的结果/导出 UI 模板的情况下，按现有共享页面语言实现了 `TaskResultView`（加载/未完成/空/错误/成功、结果只读、来源与布局展示、异步导出进度、下载与自定义文件名），并在“我的任务”中接通 result/export 入口。图片导出页当前提供“上传 013 渲染产物”的桥接，自动渲染与最终视觉对齐仍待 A 的 013/结果模板。
- 关键实现口径（需 A/团队确认）：
  - 一次裁定一条记录，`adjudicationId` 与确认后的 `adjudicationVersionId` 相同；打回/取消保留记录并清空草稿，新裁定新建记录。
  - 客户端提交拼装后的 `result`，服务端校验并自动推导来源；`selections`/`edits` 作为恢复与审计信息原样保存，不作为服务端拼装输入。
  - 切割边界 F1 的边界集合包含裁判理由起止点；默认基底为平均 F1 最高（平局按提交时间取最近；DATETIME 同秒时以 ULID 版本标识确定最近），要素/关系默认最近提交。
  - 确认时当前阶段来源按基底/他版/裁定者编辑推导；前一阶段对象来源映射从上一 confirmed 版本复制，保留原始来源类型。
- 共享规则复核与对齐：直接复用 C 的 `AnnotationTagCatalog`、`AnnotationRelationRules`（含嵌套表达式与规范化）；新增 `testdata/annotation/shared-rules.json` 跨语言向量，B 后端 `SharedAnnotationRuleVectorsTest` 4 项与前端 `sharedAnnotationRules.spec.ts` 2 项已消费；C 的 014/015 测试待接入，未修改共享规则实现。
- 并发一致性：真实并发验证发现 MyBatis 会话级本地缓存会在行锁等待后返回旧裁定状态；在 `application.yml` 设置 `mybatis-plus.configuration.local-cache-scope: statement` 修复，并验证并发开始/确认/打回与同 requestId 重放。
- 过期上传清理：真实过期上传测试发现清理随失败请求的外层事务回滚；`ExportService` 改为 `REQUIRES_NEW` 独立事务清理，保留旧构造器供单测直接实例化。
- 本地验证：
  - 后端：`mvn test` → 220 tests，0 failures/errors（含 ElementValidator、AdjudicationRules、AdjudicationAssembler、AdjudicationControllerTest、ExportControllerTest、ExportNaming、ExportContentBuilder、ExportWorkerTest、ExportStorageTest、SharedAnnotationRuleVectorsTest 等新增测试；JBR 21 上按既有环境加 `-Djdk.attach.allowAttachSelf=true -Dnet.bytebuddy.experimental=true`）。
  - 前端：`pnpm test` → 24 files / 118 tests 通过（`NODE_OPTIONS=--no-experimental-webstorage` 规避本机 Node 24 的 jsdom localStorage 冲突）；`pnpm typecheck`、`pnpm build` 通过。
  - 真实 MySQL：MySQL 8.0 + Flyway 从空库应用 V1–V9 成功；真实 HTTP 核心流程 59 项断言通过（008→009→010 三阶段、来源映射、结果、JSON/XLSX/PNG 导出、幂等、权限、管理员摘要），边界流程 35 项断言通过（0.80 门槛 422、打回/批注/重提、取消、移交专家、原裁定者 403、专家确认、批注可见性回收、专家结束后原裁定者恢复）；另实测裁定中标注提交 409、非裁定者 pending 403、重复开始 409、`ALREADY_CONFIRMED` details、确认后保存/取消 409。
  - 多文书真实链路：两文书任务第一份关系确认后 result 仍返回 409、任务未完成；第二份确认后任务 completed，result 与 JSON 导出均含两份文书（30 项断言通过）；TaskResultView 多文书展示单测通过。
  - 并发真实链路：26 项断言通过（并发 start/confirm 不同 requestId 为 200+409、同 requestId 两次 200；reject/confirm、cancel/confirm、transfer/confirm 均恰好一个成功；DB 抽查每阶段仅 1 条裁定记录）；缓存修复后复跑核心 59、边界 35、两文书 30 项全部通过。
  - 校验/负向真实链路：33 项断言通过（显式基底替代默认基、008/009 非法提交均 422 且阶段不推进、012 上传权限/格式/文件/复用/未完成任务的异常与 201/202 正常路径）。
  - 格式/清理真实链路：26 项断言通过（匿名 401、JPG/SVG 导出成功、多图 ZIP 含 2 条目、过期上传 422 后清理且无导出记录）。
  - 跨任务/失败恢复真实链路：15 项断言通过（跨任务上传 422 且不消费原任务上传；删除暂存文件后导出 failed 且不泄漏路径、下载 409；重新上传重试成功）。
  - 011 边界真实链路：16 项断言通过（无正文打回、空批注文本 422、非专家移交 422、专家打回）。
  - 合并后最终门禁（A 终验 + B 复核）：后端 220 tests、前端 33 files / 272 tests、`pnpm typecheck`、`pnpm build` 通过；A 在真实浏览器完成 008–012 工作台、图示渲染与 012 自动渲染导出链路，Spec 008–016 于 2027-01-02 标记已验收；证据见 A 终验日志。
  - 真实数据库抽查：task1 relation 阶段两名标注员当前版本分别为 rejected/adopted；确认后的裁定记录重复确认返回 `ALREADY_CONFIRMED` 并带 `adjudicationId`/`adjudicationVersionId`。
- 未完成 / 待联调：
  - 已完成：A 的 008–011 工作台、013 图示渲染 UI 与 012 自动图示导出已随 PR #24 合入并完成终验；Spec 008–016 已验收；B 的合并后追加证据与规格同步待本次 PR 评审。
  - 待后续：C 的 014/015 测试接入共享向量；事务回滚/故障注入尚未做真实集成压测；A 最终验收列出的残余项（完整键盘/读屏人工走查、真实浏览器节点拖拽布局持久化、要素/关系裁定中手动编辑与整份采纳的真实浏览器操作、专家打回分支真实浏览器走查、多文书 ZIP 真实浏览器）待后续小任务处理。

# 004 创建标注任务开发计划

- 日期：2026-12-31
- 负责人 / Agent：B / DeepSeek Harness
- 分支：`feat/004-task-creation`
- 关联 Spec / AC：[specs/tasks/004-task-creation.md](../specs/tasks/004-task-creation.md) / AC-01–AC-10
- 相关实现：001/002/003 已由 C 合入 `main`（`bb9d67c`）；A 的 004 UI 模板已在 `frontend/src/views/TaskCreationView.vue`
- 依据：[阶段 0 验收记录](./2026-12-26-stage0-acceptance.md)、需求 v1.1、设计 v1.3、架构 v1.1、`CLAUDE.md`
- 状态：已实现，本批自动化测试通过；待用户提交与 A/C 评审

## 目标

按 Spec 004 实现“选择指南 → 导入文书 → 提取/确认裁判理由 → 分配人员 → 创建任务”的五步创建流程，创建成功后每份文书进入切割标注阶段；完成 004 后端接口、契约、迁移、测试和 004 页面接线。

## 范围

- 后端消费 C 的认证、用户候选和指南能力；实现文书导入/全文抽取、裁判理由提取、任务创建三个接口。
- 创建任务时写入任务、成员、文书和阶段状态；创建是原子操作，失败不留下任务，也不把指南标记为已使用。
- 文书支持纯文本粘贴与上传导入；上传至少支持 `.txt`、`.docx`、`.pdf`。
- 创建校验：任务名称、有效指南、至少 1 份文书、至少 2 名不同标注员、恰好 1 名裁定者、专家可选；成员必须是普通用户，专家必须具备 `expert` 权限位，管理员不得作为成员；裁判理由范围合法。
- 完成后用 A 的 004 页面模板接入真实接口（A 的模板当前用 mock 数据和单文书字段，接线时按最终契约适配）。
- 完成 004 的验证映射与验收记录；与其他 Spec 的联动只做必要接口，不扩大范围。

## 非目标

- 005 任务列表、006 草稿/提交、007 切割工作台、010 裁定、012 导出。
- 任务创建后的修改人员/文书/指南、任务删除、归档。
- 案例信息（TSK-14，P1）、批量上传/批量创建（二期）、AI 提取（二期）。
- 001–003 的认证/用户/指南实现；`GET /users/assignable` 的实现归属 C 的 user 模块（D-02）。
- 006/007 的完整工作台 UI（A 负责）。

## 已确认的口径与当前依赖

- **主键**：所有新表主键和外键使用 ULID `char(26)`（D-01）。
- **`GET /users/assignable`**：契约已有（`contracts/openapi.yaml`），按 D-02 归属 C 的 user 模块。C 在本轮未回复；为不阻塞阶段 1，本分支在 C 的 user 模块补了最小实现（`UserQueryController`/`UserQueryService`，并供 task 模块校验人员/专家）。这部分改动需 C 与 A 评审确认。
- **`requestId`**：004 不要求 `requestId`（D-03 只约束 006 提交、010 开始/确认、012 导出、015 学生提交）。
- **页面接线**：B 负责 004/005/012 页面接线，A 提供模板（D-05）；004 的 `TaskCreationView` 已接入本分支的真实 API。模板仍是单文书交互，多文书 UI 尚未扩展。
- **阶段状态**：按设计 v1.3 和 Spec 004，创建时每份文书只建立切割阶段记录（`annotating`），不预建后续阶段行；设计状态枚举没有 `not_started`。
- **状态/数据字段**：沿用设计 v1.3 的表名和字段口径，如 `document_stage.stage_status`、`task_member.role`、`annotation_slot.latest_version_id` 等；004 需要新增任务相关表，具体字段见“数据与迁移”。
- **指南标记已使用**：Spec 004 BR-08 要求与任务创建同一事务；B 不能直接访问 C 的指南 Repository。本分支已在 C 的 `GuideService` 补 `markUsed(String)`，由 `TaskService.create` 在同一事务中调用；需要 C 与 A 评审确认。
- **环境**：本机 PATH 中没有 JDK/Maven，本次使用 IntelliJ IDEA 随附的 JBR 21 与 Maven 3.9.11 执行测试；Docker/MySQL 未连接，数据库级迁移与事务回滚尚未验证。
- **文件解析依赖**：已新增 Apache POI 5.2.5（`.docx`）和 Apache PDFBox 2.0.31（`.pdf`）依赖；`.txt` 按 UTF-8 读取。依赖引入需项目组评审。

## 契约变更

在 `contracts/openapi.yaml` 中补充 004 操作与 Schema（契约先行，A 维护并审核）：

- `GET /users/assignable`：已有契约，C 实现；B 页面消费，不重复定义。
- `POST /documents/import`：`multipart/form-data` 上传文件，返回抽取后的全文、文件信息或错误；不持久化业务对象。
- `POST /documents/extract-reasoning`：按全文定位普通裁判文书“本院认为”后至“判决如下”所在句子之前，或指导性/参考案例“裁判理由”节；返回起止偏移、文本与警告。
- `POST /tasks`：提交任务名称、指南、文书列表、人员分配；成功 `201`，返回任务标识与初始阶段状态；校验失败 `422`，未认证 `401`，管理员 `403`。
- 请求/响应字段以 A 的 004 模板为基础适配（模板使用 `ExtractionResult{start,end,text,warnings}`、单文书 `documentName` 等字段）；B 按 Spec 的多文书要求调整，字段名称、多文书结构和错误码在契约评审时确定。
- 完成后运行前端契约类型生成（`pnpm gen:api`），后端实现、前端接线和契约测试同步。

## 数据与迁移

拟新增 Flyway `V4__task_creation.sql`（当前 main 已有 V1–V3；若 C 后续占用 V4，合并前同步 main 后顺延）：

- `task`：`id`、`name`、`creator_id`、`guide_id`、`status`、`created_at`、`updated_at`、`completed_at`（可空）。
- `task_member`：`id`、`task_id`、`user_id`、`role`（creator/annotator/adjudicator/expert）、`created_at`；唯一 `(task_id, user_id, role)`。创建时写入创建者行和分配人员行。
- `document`：`id`、`task_id`、`name`、`full_text`、`reasoning_start`、`reasoning_end`、`created_at`。
- `document_stage`：`id`、`task_id`、`doc_id`、`stage`、`stage_status`、`stage_locked`、`adjudication_started_at`（可空）；唯一 `(task_id, doc_id, stage)`；创建时只插入 `cutting / annotating` 一行。
- 外键 `creator_id`、`user_id` 指向 `user.id`，`guide_id` 指向 `guide.id`；`task`/`document`/`document_stage` 之间按任务创建事务写入。是否建物理外键、是否保留上传原文件，按设计/团队评审确定；当前方案只保存最终全文和裁判理由范围。
- 创建一个任务的事务内同时完成：指南“已使用”标记（调用 C 的指南应用服务）、任务/成员/文书/阶段写入；任一步失败整体回滚。

## TDD 测试计划

按 Spec 004 AC 先写失败测试，再最小实现：

- AC-01：候选列表由 C 的接口验证；B 的契约/页面接线测试确认只展示 `id/username/displayName/expertEligible`，不返回敏感字段。
- AC-02：`.txt`、`.docx`、`.pdf` 夹具导入成功并返回非空全文；不支持类型、损坏文件、空文本返回 `422`。
- AC-03：普通裁判文书“本院认为…判决如下”定位；指导性/参考案例“裁判理由”定位；找不到/范围可疑返回警告且结果可人工修改。
- AC-04/05/06/07/08：合法创建、人数/角色/用户/专家/管理员校验、兼任提示、多文书阶段状态、范围越界、原子回滚、指南未误标记。
- AC-09：004 页面各步骤必填校验、导入/提取中状态、提交中禁用、失败保留输入、键盘操作。
- AC-10：匿名 `401`、管理员 `403`；创建者只能使用本人管理下的导入内容；响应无敏感字段。
- 领域规则（裁判理由范围校验、人员组合、指南使用事务）使用纯单元测试；Controller 使用 MockMvc；跨模块用户/指南调用用 Mock 隔离；页面使用 Vitest + Vue Test Utils。
- 测试夹具使用合成文书；不写入真实裁判文书或个人信息。

## 页面接线

- 使用 A 的 `TaskCreationView.vue` 的交互结构、样式和状态组件，接入真实 API：`GET /guides`、`GET /users/assignable`、`POST /documents/import`、`POST /documents/extract-reasoning`、`POST /tasks`。
- 当前模板是单文书、mock 数据（`workspaceMock`，`.txt` 在浏览器本地读取，`.docx/.pdf` 未发送到后端）；接线时需按最终契约改为调用接口，并与 A 确认 AC-07 的多文书表现（模板可能需要 A 补充多文书交互或由 B 在模板内扩展，不改设计 token）。
- 覆盖加载/空/错误/提交中状态、逐步校验、失败保留输入、键盘可达性、1440/1280 视口。
- 001 的登录态和路由守卫沿用 A 的现有实现。

## 步骤清单

- [x] 从最新 `main`（`bb9d67c`）创建 `feat/004-task-creation`
- [x] 阅读 004 Spec、阶段 0 验收记录、A/C 最近日志与当前代码
- [ ] 与 C 确认并落定：`GET /users/assignable` 实现、用户校验应用服务、指南 mark-used 服务（C 未回复；本分支已补最小支撑，待 C/A 评审）
- [ ] 与 A 确认：004 模板多文书支持、字段适配和按钮/状态扩展边界（已接线单文书交互，多文书交互待确认）
- [x] 更新 `contracts/openapi.yaml`（004 缺失操作与 Schema）；生成前端类型（A 评审待 PR）
- [ ] 写 `V4` 迁移草案并在测试库验证可回放（SQL 已写入；尚未连接 MySQL 验证）
- [x] 编写领域/接口/页面测试并通过（测试与实现同批推进，未单独记录红灯运行）
- [x] 实现 004 后端与前端接线，补齐错误码与事务边界
- [x] 运行后端与前端测试、类型检查与构建；记录真实结果
- [x] 更新 Spec 004 验证映射与验收记录；补 `logs/` 单条目日志
- [ ] 提交 PR 并请 A/C 评审

## 待确认问题与风险

1. **C 模块支撑代码待确认**：`GET /users/assignable`、用户查询/校验服务、指南 mark-used 均由 B 在本分支补在 C 的模块中，因为 C 在本轮没有回复。代码按 D-02 归属需要 C 与 A 评审；若 C 后续另做实现，合并前需对齐，避免重复接口。
2. **模板多文书**：A 的 004 模板目前只支持一份文书；Spec AC-07 的后端/接口已支持多文书，但 UI 仍按单文书提交。需要 A 确认是否补模板，或允许 B 在模板内扩展交互结构。
3. **文件解析依赖**：已加入 Apache POI 5.2.5 与 Apache PDFBox 2.0.31，需项目组评审；PDF 扫描件/OCR 不属于本批（无法提取文本时按失败处理）。
4. **上传原文件**：当前方案只保存最终全文与裁判理由范围，不保留上传原文件。若必须按架构保存原文件，需要新增临时文件/存储方案并调整契约。
5. **数据库验证**：V4 迁移与数据库级事务回滚未在 MySQL 上执行；本轮测试为领域/应用/控制器单元测试和前端组件测试。
6. **阶段 0 计划注记**：A 的阶段 0 验收记录提醒 B 在开始阶段 1 前更新 `plans/2026-12-26-b-stage0-module-design.md` 的验收注记/清单状态；该文档尚未同步。

## 实施结果（2026-12-31）

- 后端：80 tests，0 failures，0 errors；包含 C 侧 001–003 既有用例，以及本轮新增 43 条 004 用例。
- 前端：11 个测试文件、46 tests 全部通过；`vue-tsc --noEmit` 通过；`vite build` 构建通过。
- 契约：新增文书导入、裁判理由提取、任务创建操作与 Schema；前端生成类型已更新。
- 迁移：新增 `V4__task_creation.sql`（task/task_member/document/document_stage）。
- 页面：`TaskCreationView` 从 mock 切到真实 API；增加文件上传导入中的状态、导入错误提示与创建结果 warning 展示。
- C 模块支撑：user 模块新增 assignable/user 查询实现与控制器，guide 模块新增 markUsed。
- 验证限制：未连接 MySQL，未跑端到端/人工可访问性验收；AC-04 的“成员在我的任务中可见”依赖 005；模板仍为单文书。


## 验证命令

```bash
# 后端（本轮使用 IntelliJ 随附 JBR 21 + Maven 3.9.11；release 17）
cd backend
mvn test

# 前端（本轮以等价命令运行；正常环境也可用 pnpm test / pnpm build）
cd frontend
node node_modules/vitest/vitest.mjs run
node node_modules/vue-tsc/bin/vue-tsc.js --noEmit
node node_modules/vite/bin/vite.js build
```

本轮 Mockito 需要在 surefire JVM 上加 `-DargLine=-Djdk.attach.allowAttachSelf=true`；数据库集成测试未在本轮执行。

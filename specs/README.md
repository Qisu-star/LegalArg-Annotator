# LegalArg-Annotator Spec 索引

本目录存放开发前需要确认的可执行意图：为什么做、用户能完成什么、本次边界、业务规则、验收标准与验证方式。编写规范沿用 [`template/README.md`](./template/README.md) 与 [`template/_template.md`](./template/_template.md)。

需求基线为[《LegalArg-Annotator 需求文档 v1.1》](../requirements/LegalArg-Annotator需求文档v1.1.md)，设计基线为[《LegalArg-Annotator 设计文档 v1.3》](../requirements/LegalArg-Annotator设计文档.docx)，技术约定见 [architecture.md](../architecture.md)。

本批 Spec 初稿日期：**2026-12-22**；对应需求 v1.1、设计 v1.3、架构 v1.1。

## 组织方式

**按业务模块组织，不按 `frontend/`、`backend/` 拆分。** 模板要求“一个 Spec 对应一项可独立验收的用户能力，范围过大时按用户结果拆分，不按前端、后端或文件目录拆分”。因此每份 Spec 同时描述用户可见行为、业务规则和 Contract 影响，前端、后端与契约测试共同以同一组 AC 验收。

目录与建议责任线（仅用于分工协调，不代表 Spec 只属于某一个人）：

| 目录 | 业务范围 | 建议主要责任线 | Spec |
| --- | --- | --- | --- |
| [`platform/`](./platform/) | 账号、登录导航、用户权限位、指南管理 | 平台 + 教学后端 | 001–003 |
| [`tasks/`](./tasks/) | 创建任务、我的任务、管理员任务管理 | 标注后端 + 前端/集成 | 004–005 |
| [`annotation/`](./annotation/) | 草稿与提交、切割/要素/关系工作台 | 标注后端 + 前端 | 006–009 |
| [`adjudication/`](./adjudication/) | 拼装裁定确认、打回批注、专家移交 | 标注后端 + 前端 | 010–011 |
| [`export/`](./export/) | 结果查看与导出 | 标注后端 + 前端 | 012 |
| [`diagram/`](./diagram/) | 论证图示派生、渲染与布局 | 前端/图示 | 013 |
| [`teaching/`](./teaching/) | 教师发布作业、学生作答、统计 | 平台 + 教学后端 + 前端 | 014–016 |
| [`quality/`](./quality/) | 工作台通用交互与质量约束（跨模块） | 前端 + 集成 | 017 |

## Spec 清单

| 编号 | 名称 | 模块 | 状态 |
| --- | --- | --- | --- |
| 001 | [账号注册登录与登录后导航](./platform/001-account-auth-and-navigation.md) | platform | 已验收（2026-12-31） |
| 002 | [用户与权限位管理](./platform/002-user-permission-management.md) | platform | 已验收（2026-12-31） |
| 003 | [指南管理与查看](./platform/003-guide-management.md) | platform | 已验收（2026-12-31） |
| 004 | [创建标注任务](./tasks/004-task-creation.md) | tasks | 已验收（2026-12-31） |
| 005 | [我的任务与管理员任务管理](./tasks/005-my-tasks-and-task-management.md) | tasks | 已验收（2026-12-31） |
| 006 | [标注草稿、提交与重复提交（三阶段通用）](./annotation/006-annotation-draft-and-submission.md) | annotation | 已验收（2026-12-31） |
| 007 | [切割工作台](./annotation/007-cutting-workbench.md) | annotation | 已验收（2026-12-31） |
| 008 | [要素（命题）标注工作台](./annotation/008-element-workbench.md) | annotation | 已验收（2027-01-02） |
| 009 | [关系标注工作台](./annotation/009-relation-workbench.md) | annotation | 已验收（2027-01-02） |
| 010 | [拼装裁定与确认采纳](./adjudication/010-adjudication-assembly-and-confirm.md) | adjudication | 已验收（2027-01-02） |
| 011 | [打回批注、取消裁定与专家移交](./adjudication/011-adjudication-reject-and-expert.md) | adjudication | 已验收（2027-01-02） |
| 012 | [任务结果查看与导出](./export/012-result-view-and-export.md) | export | 已验收（2027-01-02） |
| 013 | [论证图示的派生、渲染与布局](./diagram/013-argument-diagram.md) | diagram | 已验收（2027-01-02） |
| 014 | [教师发布与管理作业](./teaching/014-homework-publishing.md) | teaching | 已验收（2027-01-02） |
| 015 | [学生做作业与结果对比](./teaching/015-student-homework.md) | teaching | 已验收（2027-01-02） |
| 016 | [作业统计（提交人数与正确率）](./teaching/016-homework-statistics.md) | teaching | 已验收（2027-01-02） |
| 017 | [工作台通用交互与质量约束](./quality/017-workbench-interaction-and-quality.md) | quality | 草案 |

## 编号、状态与基线

- `template/` 下的 `001–003` 仅作编写示例，与项目 Spec 编号无关、不占用项目编号。本项目 Spec 从 **001** 起独立按三位递增编号，编号不复用；同一编号在文件名与标题中保持一致。
- 本批 Spec 初始均为**草案**，按“确认 → 实现 → 验收”推进；截至 2027-01-02，001–016 已由团队/A 终验标记为“已验收”（各自验收记录列明已执行与未执行项），017 仍为草案（跨模块质量约束，随后续质量补强单独收口）。
- 本批覆盖**需求 v1.1 的 P0 行为**；P0 是本期验收基线。
- **P1** 属需求 §8.2 的可裁剪项，本批 Spec 在相关 `非目标` 中列出，待 P0 稳定后按模板更新或补写后再实现；**P2 与 §5.12 二期扩展**（AI 辅助、批量创建等）未纳入本批 Spec。
- 核心流程的跨功能规则（如阶段按文书独立推进、版本只追加、最终数据以关系裁定版本为准、任务不删除、导出只给任务参与者）在各 Spec 的业务规则中落到具体可观察行为；全局数据与安全约定以设计文档第 4、6 章和需求 v1.1 §6、§7 为准。

## Contract 约定

- **HTTP 基地址统一为 `/api`**；本目录 Spec 的 `Contract 影响` 中列出的路径为相对业务路径（如 `POST /tasks` 对应请求 `/api/tasks`），与设计文档附录 A 保持一致。`contracts/openapi.yaml` 已建立；当前 **0.9.0** 包含健康检查、001–012 与 014–016 已落地接口（001–007 认证/用户/指南/任务/标注切割、004 的 `GET /users/assignable`、008/009 按 stage 的 oneOf、010/011 裁定与批注、012 结果/导出/图示上传与参与者导出记录列表 `GET /tasks/{taskId}/exports`、`MyTaskAction.adjudicationId` 与 014–016 教学接口）；0.9.0 由 A 验收补充 `AdjudicationPending` 的 `document`、`elements` 与 `AdjudicationDetail` 的 `document`、`experts` 字段（向后兼容，已同步生成前端类型）。A 的 008–011 工作台、013 图示 UI 与 012 自动图示导出已合入并通过真实链路验收。其余 Spec 的实现应与其**同批更新**，字段、Schema 与错误体以 OpenAPI 为权威。
- 若后续 Spec 与设计文档附录 A 的路径或语义不一致，先在 Contract 评审中确认，再同步修订设计文档；不得以某一方当前代码为默认答案。
- 认证：需要登录的接口在未认证时返回 `401`；已认证但无权限返回 `403`；资源不存在返回 `404`；状态冲突/并发冲突返回 `409`；输入或业务校验失败返回 `422`。错误体统一为 `{ "code": "...", "message": "...", "details": ... }`（`details` 可为空）。
- 列表响应统一为 `{ items, total, page, pageSize }`（除非单个 Spec 另有说明）；空结果返回 `200` 和空 `items`，不返回 `404` 或 `500`。
- `requestId` 幂等字段仅对以下写操作强制，且作为 **JSON 请求体字段**（1–128 字符，不是 header）：006 的 `POST /annotations/{taskId}/{docId}/{stage}/submit`、010 的 `POST /adjudications/start` 与 `POST /adjudications/{id}/confirm`、012 的 `POST /tasks/{taskId}/exports`、015 的 `POST /homework/{id}/submissions`。同一已认证用户、同一操作在 5 分钟内重放同一 `requestId` 只执行一次并返回首次成功结果；其他写操作不要求该字段（阶段 0 验收决议 D-03，见 `plans/2026-12-26-stage0-acceptance.md`）。

## 权限与可见性速查

| 身份 | 任务相关 | 其它 |
| --- | --- | --- |
| 未登录 | 不可访问任何业务页面与接口 | 仅登录/注册公开入口 |
| 普通用户（含师生用户） | 只在“我的任务”看到本人参与（含创建）的任务；可创建任务；作为任务角色参与标注/裁定；完成后查看/导出最终结果 | 查看指南；教师/学生权限位分别获得作业发布/作答能力；专家权限位可被指定为专家 |
| 系统管理员 | 只在“任务管理”看到全部任务元数据与导出记录，不显示文书正文/标注/裁定/导出文件，不导出结果内容；不创建任务、不参与标注/裁定/教学 | 管理用户权限位、管理指南 |

> 任务内角色（创建者/标注员/裁定者/专家）在各 Spec 中分别约束；专家只有在任务配置了专家且完成移交后才进入裁定。任务创建后不能调整人员、文书或指南；正式任务不提供删除。

## 需求覆盖索引

| 需求范围（需求 v1.1） | 对应 Spec |
| --- | --- |
| USR-01–04、USR-30–35 账号、登录、导航与路由守卫 | 001 |
| USR-06–11 角色规则、管理员边界；USR-20–21 用户与权限位管理 | 002、004、005、012 |
| GUD-01–05 指南导入、查看与使用后不可变 | 003 |
| TSK-10–13、15–16 创建任务与文书处理；TSK-22–24 变更限制与不可删除 | 004、005 |
| TSK-01–06、08–09 阶段推进、锁定、打回、最终数据与可见性 | 006、010、011、012 |
| TSK-17–19、21 我的任务与管理员任务管理 | 005 |
| CUT-01–02、04–12 切割工作台与切割裁定输入 | 007、006、010 |
| ANN-01–12 要素工作台；ANN-20–28 关系工作台 | 008、009、006 |
| ADJ-00–05、30–34、40–51、53–54 裁定模型、拼装、门槛、生命周期 | 010、011 |
| ADJ-10–13、20–22、48–49 打回批注、专家移交 | 011 |
| EXP-01–07、09、11 结果查看、导出、冻结与记录 | 012 |
| DGM-01–05、08–09 图示派生、渲染、布局与审查 | 013 |
| TCH-01–02、10–16、18、21 教学（发布、作答、对比、统计、隔离） | 014、015、016 |
| NFR-02/03/04/10/11/12/20/21 交互与质量约束 | 017（导出异步/进度另见 012） |
| DAT 与其余 NFR（鉴权、最小可见、不可删除、指南不可变等） | 各 Spec 的 AC 及设计文档第 4、6 章；不单独设立用户能力 Spec |

## 暂不纳入本批的 P1 / P2

**P1（需求 §8.2 可裁剪；后续更新或补写 Spec 后再实现）**：USR-22 用户搜索；GUD-06/07 指南发版与版本号格式；TSK-14/CUT-03 案例信息；ANN-07 批量分配（要素）、ANN-29 关系顺序引导、ANN-30 修改已建关系；ADJ-52 裁定记录；EXP-08 导出附标签清单快照；TCH-03 教师删除作业；DGM-06/07 自动布局与多图、DGM-10 图上交互边界；以及 NFR-13/14/15/22/33/40/42 等 P1 质量项中尚未落入本批 AC 的部分。专家移交后的基本待办可见性（ADJ-23 所需）作为移交可用的必要行为纳入 011。

**P2 / §5.12 二期**：助教角色；专家介入历史与多专家协同；作业单份概览、修改/复用/自动图示、教学沙箱；任务“下一条”领取；边界异议；合并已建命题；导出再导入；AI 辅助标注；批量创建与工作组；复杂教学统计；密码找回/批量建号等。以上不在本批 Spec 中承诺实现。

## 验收命令约定

仓库已进入阶段 3 验收收尾；以以下命令作为验证基线，如后续增加统一根门禁脚本，以其为准并更新各 Spec 的验收记录：

- 后端：`mvn test`（以及按需 `mvn verify` / `mvn -Dtest=... test`）；
- 前端：`pnpm test`、`pnpm build`（以及类型检查 / lint 脚本）；
- 人工验收：按各 Spec 的可复现步骤记录环境与结果。

当前状态（2026-12-31）：Spec 001–007 已由用户确认（001–004 于 2026-12-26，005–007 于 2026-12-31）。A/B/C 阶段 1 代码已合入 `main`；PR #10（验收修复）、PR #11（凭证保护补合）与 PR #12（阶段 2 006/007 切割工作台 UI）均已合并到 `main`。A 侧 PR #12 完成 006/007 切割工作台前端与“我的任务”入口桥接（含 `MyTaskAction.stage/docId` 可选字段）：后端 `mvn test` 127 tests 通过（当前 JDK 25 需附加 `-Djdk.attach.allowAttachSelf=true -Dnet.bytebuddy.experimental=true`；项目 release 17）；前端 `pnpm test` 在 PR #12 为 13 test files / 65 tests 通过；阶段 2 A 侧验收收尾分支 `fix/stage2-a-acceptance` 修复创建任务确认页对无显示名人员展示并补回归测试后为 13 test files / 66 tests 通过，`pnpm build` exit 0。在 `.spike` 独立临时 MySQL 8.0.46 + 带保护后端 + API 模式前端 + 无头 Edge 上，已验证 Flyway V1–V5、真实注册/登录/权限/指南/任务、从“我的任务”进入切割工作台、预切/合并/拆分/撤销重做/清空重置、草稿保存与离开重进恢复、首次提交、另一标注员提交后进入待裁定、再次拆分重提生成新版本、1440/1280 无横向溢出；旧草稿优先于当前有效版本的问题已修复并补回归测试。阶段 2 A 侧验收收尾已通过真实最小闭环：普通用户登录 → 五步向导创建任务（真实裁判理由提取、人员分配）→ 我的任务 → 切割工作台合并并提交，服务端生成当前有效版本且阶段仍为标注中；同时修复确认页无显示名裁定者/专家显示占位符的 UI 缺陷。004/005 的完整验收记录与剩余后端/页面事项仍由 B 收口，C 继续 001–003 回归与教学准备。`JWT_SECRET`/`ADMIN_PASSWORD` 无可用默认值，强制经环境变量或根 `.env` 配置（过短/示例值启动失败）。未执行：完整键盘/读屏人工走查、真实“裁定中”锁定推进（依赖 010/011）、真实浏览器断网本地恢复与退出菜单/刷新重登、008/009 的 element/relation 阶段及 012 导出等；各 Spec 验证映射以具体“自动化/真实联调/未执行”标注为准。

阶段 2 验收修复（2026-12-31，已完成）：依据 v1.2 指南与用户确认，普通文书裁判理由提取已排除“本院认为”后紧接的全角/半角逗号与空白；Spec 004 BR-05/AC-03、`ReasoningRangeExtractor` 及测试已同步，最终真实最小闭环提取范围为 `16 – 105`（无前导逗号）。原始待办计划见 `plans/2026-12-31-stage2-a-acceptance.md`。

阶段 2 A/B 联调（2026-12-31）：在真实临时 MySQL + main 后端 + API 模式前端 + 无头 Edge 上复现并修复待裁定后裁定者“进入切割裁定”点击无反应；现对暂未接入前端的可用入口点击显示“暂未开放：对应工作台将在后续阶段提供”，不再静默无反应（前端 13 files / 67 tests；后端 127 tests）。多文书逐文书信息/切换、004 多文书 UI、旧草稿后端清理仍为 B 计划待团队确认的后续/已知限制，不阻塞单文书最小闭环；详见 `plans/2026-12-31-stage2-ab-integration.md`。

阶段 2 / M2 最终验收（2026-12-31，A 侧检查并通过）：Spec 001–007 状态更新为已验收。PR #17 合并后 `main` 曾因残留 `UserCurrentUserLoader` 与 main 的 `CurrentUserLoader.loadById` 不兼容而编译失败；A 清理重复加载器与测试后恢复。最终门禁：后端 `mvn test` 130 tests、0 failures；前端 `pnpm test` 13 files / 73 tests；`pnpm build` exit 0。最终代码上真实临时 MySQL 8.0.46 + 后端 + API 模式前端 + 无头 Edge 复跑最小闭环通过；待裁定入口（真实 API `adjudicate` enabled/stage/docId + 暂未开放提示）、指南写方法 405、退出 204 通过。已知限制与未执行项：004/005 多文书 UI 与逐文书列表、010/011 裁定/打回与真实“裁定中”锁定、真实浏览器断网本地恢复与完整读屏走查未执行；详见 `plans/2026-12-31-stage2-final-acceptance.md` 与 A 最终验收日志。

阶段 3 A 侧模板（2026-12-31，mock 先行）：按 014–016 草案交付教学 UI 模板与共享组件（教师/学生作业列表、发布作业、教师参考答案详情、学生做作业、结果对比、作业统计），使用合成数据且不修改契约/后端/迁移；当时 014–016 Spec 为草案，随后由 C 接入真实教学 API（见下段与状态表）。前端 `pnpm test` 22 files / 104 tests 通过、`pnpm build` exit 0；Mock 模式 1440/1280 浏览器走查无横向溢出。当时 008–012 及 013 图示尚未开始；随后由 A/B 补齐并经 A 终验（见下文与状态表）；详见 `plans/2026-12-31-stage3-teaching-ui-templates.md`。

阶段 3 C 侧教学实现与页面接线（2027-01-02，C 原交付记录）：按 014–016 草案新增契约 0.7.0（6 个教学 operation 与 Schema）、Flyway V6（`homework`/`submission`）与教学后端（发布/列表/详情/一次提交判分/结果/聚合统计）；前端 6 个页面从 mock 切换真实 API，发布页接入指南、文书导入与裁判理由提取/范围校对，关系规范化对齐 009 BR-04/015 BR-07；公共规则暂置 `common/annotation` 供 B 的 008/009 复核复用。门禁：后端 `mvn test` 180 tests、前端 `pnpm test` 22 files / 108 tests、`pnpm build` 通过；真实临时 MySQL（Flyway V1–V6）+ API 模式前端 + 无头 Edge：API 联调 43 项、命题浏览器 E2E 23/23、关系 E2E 9/9 通过，1440/1280 无横向溢出。未执行完整键盘/读屏人工走查；当时 014–016 Spec 状态为草案；A 终验复核后已于 2027-01-02 标记为已验收（见状态表与 A 段）。详见 `plans/2027-01-01-stage3-teaching-c.md`。

阶段 3 B 侧标注、裁定与导出（2027-01-02，B 原交付与 PR #23 记录）：实现 008/009 要素与关系后端、010 拼装裁定与确认、011 打回/取消/专家移交、012 结果/异步导出与图示上传，并补齐 005 的批注/专家/结果入口与管理员导出摘要；契约 0.8.0、Flyway V7–V9、012 结果页 `TaskResultView`。复用 C 的标签/关系共享规则并新增 `testdata/annotation/shared-rules.json` 跨语言向量（B 后端 4 项、前端 2 项测试消费，C 的 014/015 测试待接入）。门禁：后端 `mvn test` 220 tests、前端 `pnpm test` 24 files / 118 tests、`pnpm build` 通过；真实 MySQL 8（Flyway V1–V9）+ HTTP 核心 59 项、边界 35 项、两文书 30 项、并发 26 项、校验/负向 33 项、格式/清理 26 项及跨任务/失败恢复 15 项断言通过（显式基底、008/009 非法提交 422、012 上传异常矩阵、JPG/SVG/多图 ZIP、匿名与过期上传、跨任务上传、失败 worker 与重试；并发 start/confirm、reject/confirm、cancel/confirm、transfer/confirm；期间修复 MyBatis 会话级缓存导致锁后读旧状态、过期上传清理随失败请求回滚的问题；第一份完成后 result 仍 409，全部完成后任务 completed，结果与 JSON 导出含两份文书）。以上为 B 阶段记录；A 侧 008–011 工作台、013 图示与 012 自动图示导出随后补齐并经 A 终验，008–012 Spec 已标记为已验收（见下段与状态表）；PR #22 已合并（merge commit `f824c56`），追加清理修复 PR #23（<https://github.com/Qisu-star/LegalArg-Annotator/pull/22>、<https://github.com/Qisu-star/LegalArg-Annotator/pull/23>）；详见 `plans/2027-01-02-stage3-b-annotation-adjudication-export.md` 与 B 阶段 3 日志。

阶段 3 A 侧补齐与最终验收（2027-01-02，Spec 008–016 标记已验收）：按阶段 3 出口补齐 A 侧全部缺口——008 要素工作台、009 关系工作台、010/011 裁定工作台（待裁定对比/差异高亮/开始/逐项拼装/整份采纳/保存草稿/确认/全部打回与批注/取消/专家移交/专家裁定权）、011 批注查看页、013 论证图示（`domain/diagram.ts` + X6 `ArgumentDiagram.vue`，含符号/嵌套/有向与无向边/I 同框“/”、布局保存与只读/键盘/文本替代/空态/SVG·PNG·JPG 导出）并接入 009/010/012；012 结果页新增每份文书只读图示与“自动渲染当前最终版本 → 上传 → 创建导出”流程；MyTasks 接通 element/relation/adjudicate/comments 入口；契约升至 0.9.0（补充裁定响应 `document`/`elements`/`experts` 并重新生成前端类型），后端 DTO/服务/控制器测试同步。门禁：后端 `mvn test` **220 tests，0 failures，0 errors**；前端 `pnpm test` **33 files / 272 tests 通过**；`pnpm typecheck`、`pnpm build` 通过。真实链路（`.spike` 独立临时 MySQL 8.0.46 3307 + 后端 8080 + API 模式前端 5173 + 无头 Edge，Flyway V1–V9）：裁定者切割裁定确认（F1 85.7%、差异边界选择、来源映射）；ann1 在要素工作台标注/保存草稿/提交；要素裁定打回并附 P2 批注 → ann1 从“我的任务”查看批注并重提 → 取消裁定 → 重提 → 移交专家 → 专家在“我的任务”进入并确认；ann1 在关系工作台建立 J(P1,P2) 与嵌套 S(J(P1,P2),P3) 并提交，图示真实渲染 5 节点 4 边；adj 在关系裁定采用差异关系、确认后任务完成；结果页渲染最终图示并自动渲染导出 SVG（5,177B）/PNG（11,775B，PNG 签名）/JPG（3,716B，JPEG 签名）/XLSX（7,109B，Office ZIP）/JSON（4,148B）全部下载校验成功；1440/1280 关键页面无横向溢出。已知限制与未执行项（完整键盘/读屏人工走查、真实浏览器节点拖拽布局持久化、要素/关系裁定中手动标签/关系编辑与整份采纳的真实浏览器操作、专家打回分支、多文书 ZIP 真实浏览器、C 的 014/015 测试尚未消费共享向量、A 未独立复跑教学真实链路等）均已记入各 Spec 验收记录；详见 `plans/2027-01-02-stage3-a-acceptance-workbenches-diagram.md` 与 A 阶段 3 终验日志。

## 变更管理

- 需求或行为发生变化时，先修订需求文档并记录变更；若影响 HTTP 契约，先更新 Spec 与 `contracts/openapi.yaml`，再实现。
- Spec 状态按“草案 → 已确认 → 实现中 → 已验收 → 已废弃”演进；已废弃的 Spec 保留文件并注明替代项，不复用编号。
- 任何与模板必备内容不符、或 AC 缺少验证映射的 Spec，不得进入“已确认”或“已验收”。

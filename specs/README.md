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
| 001 | [账号注册登录与登录后导航](./platform/001-account-auth-and-navigation.md) | platform | 已确认（2026-12-26） |
| 002 | [用户与权限位管理](./platform/002-user-permission-management.md) | platform | 已确认（2026-12-26） |
| 003 | [指南管理与查看](./platform/003-guide-management.md) | platform | 已确认（2026-12-26） |
| 004 | [创建标注任务](./tasks/004-task-creation.md) | tasks | 已确认（2026-12-26） |
| 005 | [我的任务与管理员任务管理](./tasks/005-my-tasks-and-task-management.md) | tasks | 已确认（2026-12-31） |
| 006 | [标注草稿、提交与重复提交（三阶段通用）](./annotation/006-annotation-draft-and-submission.md) | annotation | 已确认（2026-12-31） |
| 007 | [切割工作台](./annotation/007-cutting-workbench.md) | annotation | 已确认（2026-12-31） |
| 008 | [要素（命题）标注工作台](./annotation/008-element-workbench.md) | annotation | 草案 |
| 009 | [关系标注工作台](./annotation/009-relation-workbench.md) | annotation | 草案 |
| 010 | [拼装裁定与确认采纳](./adjudication/010-adjudication-assembly-and-confirm.md) | adjudication | 草案 |
| 011 | [打回批注、取消裁定与专家移交](./adjudication/011-adjudication-reject-and-expert.md) | adjudication | 草案 |
| 012 | [任务结果查看与导出](./export/012-result-view-and-export.md) | export | 草案 |
| 013 | [论证图示的派生、渲染与布局](./diagram/013-argument-diagram.md) | diagram | 草案 |
| 014 | [教师发布与管理作业](./teaching/014-homework-publishing.md) | teaching | 草案 |
| 015 | [学生做作业与结果对比](./teaching/015-student-homework.md) | teaching | 草案 |
| 016 | [作业统计（提交人数与正确率）](./teaching/016-homework-statistics.md) | teaching | 草案 |
| 017 | [工作台通用交互与质量约束](./quality/017-workbench-interaction-and-quality.md) | quality | 草案 |

## 编号、状态与基线

- `template/` 下的 `001–003` 仅作编写示例，与项目 Spec 编号无关、不占用项目编号。本项目 Spec 从 **001** 起独立按三位递增编号，编号不复用；同一编号在文件名与标题中保持一致。
- 本批 Spec 均为**草案**，尚待项目组确认；实现前将状态推进为“已确认”，实现并取得全部证据后推进为“已验收”。
- 本批覆盖**需求 v1.1 的 P0 行为**；P0 是本期验收基线。
- **P1** 属需求 §8.2 的可裁剪项，本批 Spec 在相关 `非目标` 中列出，待 P0 稳定后按模板更新或补写后再实现；**P2 与 §5.12 二期扩展**（AI 辅助、批量创建等）未纳入本批 Spec。
- 核心流程的跨功能规则（如阶段按文书独立推进、版本只追加、最终数据以关系裁定版本为准、任务不删除、导出只给任务参与者）在各 Spec 的业务规则中落到具体可观察行为；全局数据与安全约定以设计文档第 4、6 章和需求 v1.1 §6、§7 为准。

## Contract 约定

- **HTTP 基地址统一为 `/api`**；本目录 Spec 的 `Contract 影响` 中列出的路径为相对业务路径（如 `POST /tasks` 对应请求 `/api/tasks`），与设计文档附录 A 保持一致。`contracts/openapi.yaml` 已建立；当前包含健康检查、001–007 的认证/用户/指南/任务/标注切割接口、004 的 `GET /users/assignable` 与 012 的图示上传接口；`MyTaskAction` 另含可选的 `stage`/`docId` 供 006/007 工作台定位（4 参兼容构造保留）。其余 Spec 的实现应与其**同批更新**，字段、Schema 与错误体以 OpenAPI 为权威。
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

仓库已初始化并进入阶段 1 实现；以以下命令作为验证基线，如后续增加统一根门禁脚本，以其为准并更新各 Spec 的验收记录：

- 后端：`mvn test`（以及按需 `mvn verify` / `mvn -Dtest=... test`）；
- 前端：`pnpm test`、`pnpm build`（以及类型检查 / lint 脚本）；
- 人工验收：按各 Spec 的可复现步骤记录环境与结果。

当前状态（2026-12-31）：Spec 001–007 已由用户确认（001–004 于 2026-12-26，005–007 于 2026-12-31）。A/B/C 阶段 1 代码已合入 `main`；PR #10（验收修复）已合并，凭证保护提交因晚于 PR #10 合并而单独位于 PR #11（`fix/default-credential-guard`，待合并），阶段 2 分支已 cherry-pick 该提交后再联调。阶段 2 A 侧分支 `feat/006-007-cutting-workbench-ui` 完成 006/007 切割工作台前端与“我的任务”入口桥接（含 `MyTaskAction.stage/docId` 可选字段）：后端 `mvn test` 127 tests 通过（当前 JDK 25 需附加 `-Djdk.attach.allowAttachSelf=true -Dnet.bytebuddy.experimental=true`；项目 release 17）；前端 `pnpm test` 13 test files / 65 tests 通过、`pnpm build` exit 0。在 `.spike` 独立临时 MySQL 8.0.46 + 带保护后端 + API 模式前端 + 无头 Edge 上，已验证 Flyway V1–V5、真实注册/登录/权限/指南/任务、从“我的任务”进入切割工作台、预切/合并/拆分/撤销重做/清空重置、草稿保存与离开重进恢复、首次提交、另一标注员提交后进入待裁定、再次拆分重提生成新版本、1440/1280 无横向溢出；旧草稿优先于当前有效版本的问题已修复并补回归测试。`JWT_SECRET`/`ADMIN_PASSWORD` 无可用默认值，强制经环境变量或根 `.env` 配置（过短/示例值启动失败）。未执行：完整键盘/读屏人工走查、真实“裁定中”锁定推进（依赖 010/011）、真实浏览器断网本地恢复与退出菜单/刷新重登、008/009 的 element/relation 阶段及 012 导出等；各 Spec 验证映射以具体“自动化/真实联调/未执行”标注为准。

## 变更管理

- 需求或行为发生变化时，先修订需求文档并记录变更；若影响 HTTP 契约，先更新 Spec 与 `contracts/openapi.yaml`，再实现。
- Spec 状态按“草案 → 已确认 → 实现中 → 已验收 → 已废弃”演进；已废弃的 Spec 保留文件并注明替代项，不复用编号。
- 任何与模板必备内容不符、或 AC 缺少验证映射的 Spec，不得进入“已确认”或“已验收”。

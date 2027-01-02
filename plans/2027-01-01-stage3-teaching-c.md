# 阶段 3 C｜014–016 教学后端实现与页面接线

- 日期：2027-01-01
- 负责人 / Agent：徐若楠（C）/ DeepSeek Harness
- 分支：`feat/stage3-teaching-c`（基于 `origin/main` `6616ff6`，含 A 的 PR #19 教学 UI 模板）
- 关联 Spec：
  - [014 教师发布与管理作业](../specs/teaching/014-homework-publishing.md)
  - [015 学生做作业与结果对比](../specs/teaching/015-student-homework.md)
  - [016 作业统计](../specs/teaching/016-homework-statistics.md)
  - 复用依赖：[006 草稿与提交](../specs/annotation/006-annotation-draft-and-submission.md)、[007 切割工作台](../specs/annotation/007-cutting-workbench.md)、[008 要素工作台](../specs/annotation/008-element-workbench.md)、[009 关系工作台](../specs/annotation/009-relation-workbench.md)、004/005/003
- 依据：开发工作文档 §3.2 阶段 3（C 职责）、阶段 2 准备稿 `plans/2026-12-31-c-014-016-prep.md`、A 的阶段 3 计划 `plans/2026-12-31-stage3-teaching-ui-templates.md`、B 的 `plans/2026-12-31-b-008-012-prep.md`、`architecture.md`、`CLAUDE.md`

## 0. 起点与依赖结论

- 最新 `main`：`6616ff6`（PR #19 已合并）。工作区干净；阶段 3 分支从 `origin/main` 新建。
- **Spec 014–016 仍为「草案」**：本分支按当前草案内容实现，不擅自改结论或状态；完成实现与验证后在 Spec 验证映射记录实测证据，状态变更与验收留给团队评审确认。
- **契约**当前没有 `/homework*` operation 或要素/关系/答案 Schema；本分支按「Contract 先行」新增，PR 请 A 评审契约。
- **A 的教学 UI 模板已合入**：`frontend/src/domain/teaching.ts`、`mocks/teaching.ts`、6 个页面视图与共享组件；模板目前调用 mock。页面字段与 `domain/teaching.ts` 的 `HomeworkSummary/HomeworkDetail/HomeworkResult/HomeworkStats` 对齐。
- **B 的共享规则与 008–012 尚未落地**：当前后端没有关系表达式规范化、标签目录校验等共享实现；`guide.tags_json` 仍是扁平 `string[]`。为不阻塞 C 阶段 3，本分支把教学必需的共享规则放在 `common/annotation`（标签目录、关系校验/规范化、预切边界派生），以 Java 单元测试与前端 Vitest 镜像用例固定；跨语言共享 `testdata/` 文件未在本分支建立，待 B 的 008/009 合并时统一并复核规则归属；**不复制第二套**。
- 迁移当前到 `V5`；本分支新增 `V6__teaching_homework_submission.sql`。

## 1. 范围

### 1.1 契约（contracts/openapi.yaml）

新增 tag `teaching` 与 6 个 operation（与 A 的 mock 类型对齐）：

| operation | 方法/路径 | 权限 |
| --- | --- | --- |
| listHomework | `GET /homework` | 教师（本人作业 + 提交人数）/ 学生（全部已发布 + 本人提交状态与分数） |
| publishHomework | `POST /homework` | 仅教师权限位；`201` |
| getHomework | `GET /homework/{id}` | 教师看本人（含参考答案）/ 学生看已发布（不含参考答案，`submitted`） |
| submitHomework | `POST /homework/{id}/submissions` | 仅学生权限位；`{requestId, answer}`；返回结果 |
| getHomeworkResult | `GET /homework/{id}/result` | 仅提交过的学生本人；返回参考答案、本人作答、正确率 |
| getHomeworkStats | `GET /homework/{id}/stats` | 仅作业所属教师；聚合人数与平均正确率 |

Schema：`HomeworkType`、`HomeworkGuide`、`TeachingDocument`、`TeachingElement`、`RelationOperand`、`TeachingRelation`、`TeachingAnswer`、`HomeworkSummary`、`HomeworkDetail`、`HomeworkPublishRequest`、`HomeworkSubmissionRequest`、`HomeworkResult`、`HomeworkStats`，字段与 A 的 `domain/teaching.ts` 一致；`requestId` 复用 `RequestId`。

### 1.2 数据（新迁移 `V6__teaching_homework_submission.sql`）

- `homework`：`id`(ULID)、`title`、`type`(element/relation)、`status`(published)、`guide_id` + 快照 `guide_name/guide_version`、`teacher_id`、`document_name`、`full_text`(LONGTEXT)、`reasoning_start/end`、`precut_boundaries_json`、`fixed_elements_json`（关系作业要素集合）、`reference_answer_json`、`created_at`；索引 `(teacher_id, created_at)`、`(status, created_at)`；外键指南/用户。
- `submission`：`id`、`homework_id`、`student_id`、`answer_json`、`score` DECIMAL(5,4)、`request_id` VARCHAR(128)、`submitted_at`；**UNIQUE `(homework_id, student_id)`**（一人一次 + 并发权威）、索引 `(homework_id)`；外键作业（ON DELETE CASCADE）/用户。
- 统计由 `submission` 聚合，不另建统计表；不触碰正式标注表。
- 不新增幂等表：015 提交的幂等由 `submission` 唯一键 + 保存的 `request_id`/`submitted_at` 实现（同一学生同一作业 5 分钟内同 `requestId` 重放返回首次结果；其他重复 409）。避免跨模块访问 B 的 `request_idempotency` Repository。

### 1.3 后端（modules/teaching + common/annotation）

- `common/annotation`（共享规则，待 B 评审复用）：
  - `AnnotationTagCatalog`：指南 v1.2 一级标签（非命题 6 类 + 命题 4 类）、GM/SM 子类型（GM-L/I/U/M/O；SM/SM-C，无 GM-C）、S/A/J/M/I 关系类型；标签来自指南体系：指南 `tags` 若声明了可识别分组（非命题要素/命题要素/支持（S）…同一（I）），则只允许声明分组下的标签；未声明任何可识别分组时按 v1.2 全量目录；GM/SM 必须且只能带对应子类型。
  - `RelationValidator` / `RelationNormalizer`：S/A/M 恰好 2 个操作数且保留方向，J/I 至少 2 个；操作数不重复；只能引用同集合要素或**在它之前已建立**的关系（无自引用/环）；原序表达式与规范化表达式分离；规范化按**最小要素序号升序**（J/I 递归），相同时以规范化文本稳定排序；关系集合判对用规范化表达式集合。
  - `PrecutBoundaryDeriver`：按 A 前端 `deriveCandidateBoundaries` 的同口径派生一级边界（`。；;`、引号外、绝对 UTF-16 偏移），教学发布时服务端权威计算并存储。
- `modules/teaching`：
  - `entity/Homework`、`entity/Submission`；`repository/HomeworkRepository`、`SubmissionRepository`（只访问教学表）。
  - `domain`：`TeachingAnswerValidator`（发布与提交校验）、`TeachingScorer`（015 BR-07 命题交集/(参考+多出)、关系规范化 Jaccard、空集边界、四位 HALF_UP）、`HomeworkAccessPolicy`（教师本人/学生本人/角色）。
  - `application/TeachingService`：发布（原子、失败无记录）、教师/学生列表与详情裁剪、提交（校验→判分→唯一键落库→并发/重放处理）、结果、统计；不访问 task/annotation 表，不调用导出。
  - `controller/TeachingController` + `dto`；`@RequestMapping("/homework")`；鉴权基于 `CurrentUser.permissions` + `accountType=normal`，管理员一律 403。
  - 权限口径：`GET /homework`、`GET /homework/{id}` 按有效教学角色裁剪（同时具备 teacher/student 时教师优先，与 A 前端 `teachingRoleOf` 一致）；`POST /homework`、`/stats` 需 teacher；提交与结果需 student；不存在/他人作业按不泄露存在性返回 404；未提交读结果返回 409 `NOT_SUBMITTED`（不含参考答案）。Guide 通过 `GuideService.getGuide` 应用服务读取（不访问 guide Repository），发布时快照名称/版本。
  - 发布校验：标题非空且有长度上限；类型仅 element/relation；指南存在（404）；文书全文非空、范围 `0 <= start < end <= len`；参考答案结构：命题作业至少 1 个要素且无关系，关系作业要素集合非空且至少 1 条关系；要素区间在裁判理由范围内、首尾为预切边界（连续片段）、互不重叠；标签/子类型合法；关系规则同 009。失败返回 422 且不落库。
  - 提交校验：命题只收要素（关系必须为空），区间/标签/不重叠同发布；关系作业要素只读（不传或与教师集合一致，否则 422），关系只能引用固定要素/先前关系；`requestId` 1–128 字符必填。
  - 分数持久化到 `submission.score`（千分位小数，四舍五入 HALF_UP 4 位）；结果只由本人读取；统计只返回 `homeworkId/title/type/submittedCount/averageScore`（无提交时 null）。

### 1.4 前端（在 A 模板内接线，不改公共设计系统）

- 新增 `frontend/src/api/teaching.ts`（基于生成的 `schema.d.ts`，不手写接口类型）：`listHomework`、`publishHomework`、`getHomework`、`submitHomework`、`getHomeworkResult`、`getHomeworkStats`、`listTeachingGuides`（复用 `GET /guides` 并映射 `{id,name,version}`）。
- 6 个视图把 `@/mocks/teaching` 替换为真实 API（读取 `session.accessToken`，错误显示 `ApiRequestError.message`）；保持加载/成功/空/错误四态、表单校验与提交中禁用。
- `HomeworkPublishView`：指南来自真实 `/guides`；新增文书导入能力：上传文件（`POST /documents/import`，复用 004）或粘贴全文，调用 `POST /documents/extract-reasoning` 自动定位裁判理由范围并允许人工微调起止；前端用 `derivePrecutBoundaries` 生成预切片段，发布请求携带文书（name/fullText/reasoningStart/reasoningEnd）和答案；保留模板的示例答案按钮仅作为合成演示（不与真实文书混用时可保留）。
- 对齐 A 的 `buildNormalizedRelationExpressions` 与 Spec 009 BR-04（按最小要素序号升序、递归、稳定 tie-break），用于结果页差异高亮与服务端判分同口径；在计划/PR 中标注请 A 评审该共享领域规则调整。
- 更新 6 个视图的 Vitest 用例改 mock 真实 API 模块；补发布页文书导入/提取、提交结果接线断言；`pnpm gen:api` 重新生成类型。

### 1.5 非目标

- 不实现 008–012、010/011 裁定、013 图示、012 导出；不实现作业草稿/修改/删除/复用、复杂统计。
- 不改 001–003 的既有行为与 Spec 结论；仅回归。
- 20 个 feature 中只做 014–016 后端 + 页面接线。

## 2. TDD 步骤

1. 领域测试先行（红）：`common/annotation` 标签目录、关系校验/规范化、预切边界；`teaching` 校验、判分、统计、幂等/并发、权限。
2. 服务/控制器测试（红）：Mockito 覆盖发布失败不落库、教师/学生裁剪、重复/并发/重放、统计聚合与权限；MockMvc 覆盖 6 个 operation、状态码、JSON 字段。
3. 实现并通过；后端全量 `mvn test`。
4. 前端：先改 API 模块与视图测试（红），再实现接线；`pnpm test`、`pnpm build`、`pnpm typecheck`。
5. 真实环境：独立 MySQL 库执行 V1–V6；启动后端与前端（API 鉴权模式）；API 全流程（管理员建指南/授权 → 教师发布 → 学生列表/详情/提交/结果 → 教师统计 → 重复/并发/权限/越界）；真实浏览器走查页面接线与 1440/1280 无横向溢出；结束后清理临时库。
6. 文档：更新 Spec 验证映射/验收记录（实测结果）、计划第五节结果、开发日志；提交并推送分支，给出 PR。

## 3. 风险 / 待确认

- Spec 014–016 仍为草案，若团队评审修改口径（例如空答案是否允许、指南标签过滤口径、结果未提交的状态码）需同步调整。
- B 的共享规则归属：本分支的 `common/annotation` 规则请 B 复核，后续 008/009 应复用同一实现/测试向量。
- A 的 `buildNormalizedRelationExpressions` 需与 Spec 009 BR-04 对齐，属公共领域规则调整，请 A 评审。
- 真实环境验证需临时 MySQL 库与提权运行（沙箱对 D 盘/Mockito 临时目录/子进程有限制）；不修改既有 lab 库。
- 结果未提交返回 409 为本分支确定的契约口径（不泄露参考答案）；如 A/B 希望 404 可在契约评审调整。

## 4. 进度

- [x] 起点检查：main `6616ff6`；Spec 014–016 草案；A 模板已合入；B 共享规则未落地。
- [x] 契约 + 类型生成
- [x] 公共规则 + 教学后端 + 测试
- [x] 前端接线 + 测试
- [x] 真实环境验证
- [x] 文档/提交/PR（待推送后建 PR）

## 5. 结果（2027-01-02）

- 契约：`contracts/openapi.yaml` 升级到 `0.7.0`，新增 `teaching` tag、6 个 operation 与教学 Schema；`frontend/src/api/schema.d.ts` 由 `pnpm gen:api` 重新生成。
- 后端：
  - 新增 `common/annotation`：`AnnotationTagCatalog`、`AnnotationRelationRules`、`PrecutBoundaryDeriver` 等共享规则；标签按指南声明的分组/代码裁剪，未声明可识别分组时回退 v1.2 全量目录；关系 S/A/M 保方向、J/I 按最小要素序号递归规范化、此前关系引用与去重校验；预切边界按一级边界派生。
  - 新增 `modules/teaching`：实体/仓储/DTO/领域校验与判分/应用服务/控制器；V6 迁移创建 `homework`、`submission` 两表（唯一 `(homework_id, student_id)`、`request_id`、`score DECIMAL(5,4)`）。
  - 发布原子校验；学生一次提交与同 requestId 5 分钟内重放（默认只读结果），其他重复 409；并发唯一键冲突在事务外重读首次成功结果；统计只返回聚合字段。
  - 指南经 `GuideService` 读取并快照名称/版本/标签；教学服务不访问 task/annotation/export 表或 Repository。
- 前端：
  - 新增 `api/teaching.ts`（生成类型）；6 个教学视图从 mock 切换真实 API；`GET /homework` 按角色裁剪、详情/结果/统计按学生/教师本人显示。
  - `HomeworkPublishView` 接入真实指南、`POST /documents/import`、`POST /documents/extract-reasoning`，支持全文粘贴/上传、提取并校对裁判理由起止偏移，派生预切片段后在线设置参考答案；参考答案区域在未确认范围时显示空态。
  - `buildNormalizedRelationExpressions` 对齐 009 BR-04/015 BR-07（最小要素序号升序、递归、稳定 tie-break）；`HomeworkDoView` 为每次提交生成并保持 `requestId`；所有视图保留四态与提交中禁用。
- 验证（实际运行）：
  - 后端 `mvn test`：**180 tests，0 failures，0 errors，BUILD SUCCESS**（JDK 17.0.21.1 + Maven 3.9.9；`-Djava.io.tmpdir` 指向工作区临时目录）。
  - 前端 `pnpm test`：**22 files / 108 tests 全部通过**；`pnpm build`（`vue-tsc --noEmit && vite build`）通过。
  - 真实 MySQL：独立临时库 `legalarg_stage3_verify` 从空库执行 Flyway **V1–V6 共 6 个迁移成功（version 6）**；重启后 Flyway validate 6 migrations 通过；完成后已 DROP 临时库。
  - 真实 API 联调（后端 jar，端口 18080；临时库）：**43 项检查全部通过**，含管理员建指南/授权、教师发布命题/关系作业、发布 404/422 失败不落库、列表/详情裁剪、他人作业 404、学生提交 0.3333/1.0、关系 J 规范化、重复 requestId 重放、不同 requestId 409、4 路并发（同 requestId 全部 200；不同 requestId 恰 1 成功 3 个 409）、统计 0.5555/1.0、无提交 null、权限矩阵 401/403/404、正式 `/tasks`、`/tasks/mine` 不含教学作业。
  - 真实浏览器 E2E（API 鉴权模式 Vite + 无头 Edge）：命题作业 **23/23 检查通过**、关系作业 **9/9 检查通过**；覆盖教师发布（含文书导入/裁判理由提取/参考答案）、教师参考答案详情、学生做作业/提交/结果、教师列表与统计；1440/1280 视口无横向溢出；无页面脚本异常。截图在 `e2e/screenshots-stage3/`（工作区、未提交）。
- 已知限制 / 待评审：
  - 014–016 的 Spec 仍为「草案」：本分支按草案实现并回填实测验证记录，状态变更与验收由团队评审确认。
  - 未执行完整键盘/读屏人工走查（组件测试覆盖键盘/错误关联，浏览器 E2E 未做完整键盘流程）。
  - 公共 `common/annotation` 规则的归属与跨语言共享 `testdata/` 待 B 在 008/009 对齐；`guide.tagsJson` 仍为扁平 `string[]`，本分支采用“指南声明分组则限制、无可识别分组则回退 v1.2 全量”的兼容口径。
  - 作业草稿/修改/删除/复用、复杂统计、图示与导出均未实现（Spec 非目标/后续阶段）。

# 2026-12-31 18:20 — [014–016] 阶段 2 C 侧：001–003 回归收尾与教学领域/数据表/接口准备

- 填写人：徐若楠（C）/ DeepSeek Harness
- 分支 / 提交：docs/stage2-c-teaching-prep / 本次提交
- 关联 Spec / AC：specs/teaching/014-homework-publishing.md、015-student-homework.md、016-homework-statistics.md（仅准备，非实现/非验收）；001–003 回归
- 完成内容：
  - 以最新 `main`（`a61539d`）对 001–003 做回归并记录结果；复核 B 在 C 模块内的 `GET /users/assignable`（`UserQueryService`/`UserQueryController`，D-02）与 `GuideService.markUsed`（003 BR-05）——语义、权限与事务归属符合 Spec/契约，无缺陷需改。
  - 新增准备稿 `plans/2026-12-31-c-014-016-prep.md`：014–016 教学独立域模型（Homework/Submission）、2 张教学表草案（ULID、唯一约束、索引/外键口径与 V2–V5 对齐）、6 个 operation 的接口/Schema 草案、判分与统计测试向量、与 A/B 的边界及 11 项待确认项（结构化标签目录、预切边界权威来源、答案 JSON 与 B 规则对齐、分数精度、requestId 幂等、迁移版本等）；并复核 B 的 008–012 准备计划中面向 C 的待确认项。
  - 按最新 `.env.example` 重建本地 `.env`（被 `.gitignore` 忽略、不入库）：`JWT_SECRET` 64 字符、`ADMIN_PASSWORD` 24 位（非旧演示密码 `LegalArg2026`）、`DB_PASSWORD`/`MYSQL_ROOT_PASSWORD` 24 位；不输出任何密钥值。本地无 Docker 容器/卷，不涉及旧卷密码兼容。
  - 将 001–003 验收补充分支 `fix/stage1-c-acceptance` 同步最新 `main`（含 PR #16）；PR #17 之后已被合并（旧 head `e542e93` → main `6805822`），但 main 因此带回旧的重复 `UserCurrentUserLoader` 而编译失败；后续提交 `196acc4`、`b538df8` 已删除重复类（采用 A 的 `DatabaseCurrentUserLoader`）并保留 C 侧退出日志、405、前端四态测试与验收证据，待新建后续 PR。
  - 明确本阶段边界：014–016 Spec 仍为“草案”，本次不修改 Spec 状态、不改 `contracts/openapi.yaml`、不新增教学迁移/实现代码。
- 验证：
  - 最新 `main`（`a61539d`）后端 `mvn test`（JDK 17.0.21.1 + Maven 3.9.9，`-DargLine=-Djdk.attach.allowAttachSelf=true`）：**127 tests，Failures 0，Errors 0，BUILD SUCCESS**。
  - 最新 `main` 前端 `pnpm test`（Node 24.22.3 + pnpm 11.28.5）：**13 个测试文件 / 67 tests 全部通过**；`pnpm build`（vue-tsc --noEmit && vite build）通过。
  - `git diff --check` 通过；教学准备为文档交付，无教学代码/测试可运行。
- 遗留 / 下一步：
  - 等待 A/B/团队评审 `plans/2026-12-31-c-014-016-prep.md` 第 8 节待确认项；014–016 的 Spec 仍为草案，需确认后才进入阶段 3 实现。
  - 依赖：B 的结构化标签目录/关系规范化等共享规则（008–012 前置）、A 的 014–016 UI 模板与 `/homework` 业务页；当前均未交付。
  - 需从 `fix/stage1-c-acceptance` 向 main 新建后续 PR 并合并（当前 main 编译失败；清理提交 `196acc4`、`b538df8`，分支 `b538df8` 已验证 129/73/build 通过）；合并后 001–003 验收收尾完成。
  - 阶段 3：实现 014–016 教学后端（作业/参考答案、提交与判分、统计）、Flyway 迁移、测试与页面接线。

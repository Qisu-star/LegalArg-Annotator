# 项目初始化计划

- 日期：2026-12-22
- 关联：`architecture.md`、`specs/README.md`；阶段 0 初始化范围
- 负责人 / Agent：A / DeepSeek Harness

## 目标

完成 LegalArg-Annotator 的工程初始化，形成可启动、可构建、可测试的前后端骨架、MySQL 本地环境、OpenAPI 契约骨架与 UI 设计基线，并完成首次 Git 提交。业务功能（登录、任务、标注、裁定、教学等）不在本次范围。

## 范围

- 根目录：README、`.gitignore` 更新、`.env.example`、`compose.yaml`。
- 后端：`backend/` Spring Boot 3 + Java 17（Maven）骨架；health 接口与测试；统一错误结构基础；Flyway 配置；数据库连接环境变量。
- 前端：`frontend/` Vite + Vue 3 + TypeScript 骨架；Vue Router / Pinia / Element Plus 基础；使用 OpenDesign 生成的 UI 基线风格与页面结构实现初始壳（至少健康检查与设计基线入口）；测试与构建。
- 契约：`contracts/openapi.yaml` 骨架，包含 health operation；后续由 Spec 驱动扩展。
- 设计：使用 OpenDesign MCP 生成 LegalArg-Annotator UI 基线，保存到仓库 `design/`（作为设计参考），前端初始实现采用其设计语言。
- 文档：初始化完成后在 `log.md` 追加记录；整理首次提交。
- Git：初始化完成后完成首次提交；后续按 CLAUDE.md 分支/PR 规范管理。

## 非目标

- 不实现 Specs 001–017 的业务接口与页面功能（只做外壳、健康检查和最小 smoke test）。
- 不实现数据库业务表迁移（本阶段仅 Flyway 基线/配置；业务迁移随对应 Spec 提交）。
- 不接入真实 MySQL 业务数据、对象存储或 AI 服务。
- 不进行 PR 评审流程演练（首次提交后启用分支/PR 规范）。

## 步骤

- [x] 创建 `backend/` Maven / Spring Boot 骨架与依赖（web、validation、security、mybatis-plus、flyway、mysql、springdoc）
- [x] 先写 health API 测试（红），再实现最小 health 接口与统一错误/安全基础（绿）
- [x] 创建 `frontend/` Vite + Vue 3 + TS 骨架与依赖；先用测试锁定初始壳行为
- [x] 通过 OpenDesign MCP 生成 UI 基线设计；抽取设计 token/视觉规范，落前端初始壳
- [x] 创建 `compose.yaml`、`.env.example`、`contracts/openapi.yaml`、根 README 与 `.gitignore` 更新
- [x] 运行后端 `mvn test`、前端 `pnpm test` / `pnpm build`；确认设计稿与实现一致
- [x] 追加 `log.md`；首次 Git 提交
- [x] 完成后更新本计划的结果与遗留

## TDD 计划

- 后端：先写 `HealthController` 的 MockMvc 测试（未认证可访问、返回 `status=ok`、服务标识、ISO 时间），确认失败后再实现；增加基础安全与异常处理测试（如适用）。
- 前端：先写初始壳的组件测试（渲染标题/健康状态、加载/失败状态），再实现；运行 `pnpm test` 与 `pnpm build`。
- 设计资产和配置类变更按 CLAUDE.md 的 TDD 例外记录说明。

## 风险与依赖

- OpenDesign 生成耗时不确定；设计稿生成在后台进行，工程骨架可并行搭建，最后合并其设计 token/结构。
- 本机 Java 为 25（编译目标 17），Node 24；Maven/pnpm 版本已验证可用；MySQL 容器默认不启动，仅校验 Compose 配置。
- 首次提交前需要确认 `.gitignore` 不忽略应提交的 `specs/`、`plans/`、`log.md`、`design/` 等。
- 若依赖下载受网络影响，记录实际失败与替代方案，不伪造构建/测试结果。

## 进度与结果

- 完成。后端：Spring Boot 3.3.5 / Java 17 目标骨架，`/api/health`、统一错误体基础、Spring Security 与 CORS、MyBatis-Plus/Flyway/MySQL 依赖与 `V1__baseline.sql`；`mvn -Dtest=HealthControllerTest test` 通过，`mvn -DskipTests package` 构建成功。
- 前端：Vue 3 + TS + Vite + Pinia + Router + Element Plus 骨架；初始落点页 `HomeView.vue` 接入 `/health`；`pnpm run test` 2 条通过，`pnpm run build` 成功（仅有全量引入 Element Plus 导致的大 chunk 警告，后续可按需引入优化）。
- 设计：通过 OpenDesign MCP（frontend-design 技能、Notion 设计系统方向）生成「墨蓝案卷 · 朱批细线」高保真原型，已归档到 `design/ui-baseline/`，含我的任务、标注工作台（切割）、裁定工作台、登录/注册、风格指南等；默认视图已在 Edge 无头浏览器 1440 宽度截图检查。OpenDesign 内层 Agent 未做自动化测试，其余视图尚未逐页截图复核；原型不连接后端，属于设计参考。
- 契约：`contracts/openapi.yaml` 含 `/health`；已用 openapi-typescript 生成 `frontend/src/api/schema.d.ts`。
- 环境：`docker compose config -q` 通过；本机 Docker daemon 当前未运行，未启动 MySQL，也未运行依赖数据库的完整 Spring 上下文 / 全栈联调。
- 验证环境：JDK 25（Maven `release=17`）、Node 24.18、pnpm 11.28；前端依赖安装后通过 `pnpm run test` / `pnpm run build` 验证。当前环境未额外安装 JDK 17。
- Git：初始化完成后在 `main` 上完成首次提交（按 `CLAUDE.md` 的 bootstrap 例外）；提交后后续开发使用分支/PR。
- 遗留：按 Specs 001–003 与 004–007 开启第一批迭代；安装 JDK 17（或确认本机 JDK 25 兼容）；启动 Docker Desktop 后验证 Compose + 后端完整启动；后续按需以 OpenDesign 设计基线落 Vue 页面。

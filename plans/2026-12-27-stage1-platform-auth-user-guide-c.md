# 阶段 1 · C 部分平台基础：001 认证 / 002 用户权限 / 003 指南后端与页面接线

- 日期：2026-12-27
- 成员：徐若楠（代号 C）/ Agent：Doubao
- 阶段：阶段 1（平台基础与任务后端并行，里程碑 M1）
- 关联 Spec：
  - [001 账号注册登录与导航](../specs/platform/001-account-auth-and-navigation.md)（后端实现 C；前端 A，接线配合）
  - [002 用户与权限位管理](../specs/platform/002-user-permission-management.md)（后端 + 前端接线 C）
  - [003 指南管理与查看](../specs/platform/003-guide-management.md)（后端 + 前端接线 C）
- 依据：开发工作文档 §2.2 / §3.2 阶段 1；`architecture.md` §2.4 / §2.6 / §4；阶段 0 验收决议 D-01 / D-02 / D-03 / D-05（`plans/2026-12-26-stage0-acceptance.md`）；`contracts/openapi.yaml` 现状。
- 前置状态：main 已同步至 `10840a2`，工作区干净；001/002/003 状态均为“已确认（2026-12-26）”。

## 1. 目标与范围

阶段 1 C 侧交付：

- **001 认证后端**：注册、登录、退出；密码哈希存储、凭据校验不区分用户不存在/密码错误、签发访问凭据；接入 `common` 安全链。
- **002 用户与权限位后端**：管理员用户列表、权限位授予/撤销；互斥规则与原子更新；401/403/404/422 语义；在 A 的 `UserManagementView` 模板内接真实接口。
- **003 指南管理后端**：提取预览、原子发布、登录用户列表与只读详情、已使用只读；在 A 的 `GuideManagementView` 模板内接真实接口。
- 提交 001–003 的后端 API/单元测试与前端适配器/组件测试证据。

### 非目标

- 014–016 教学后端与页面接线（阶段 3 / 4）。
- 004 任务人员候选 `GET /users/assignable` 的业务实现（D-02 归属 C 的 user 模块、由 B 消费；本批只在契约/仓储层预留，不在 001–003 验收内完成）。
- 指南发版、版本号格式校验、指南搜索/下载（P1/P2）；注册/删除账号、重置密码、批量导入（P2）。
- 密码找回、第三方登录、多设备会话、令牌刷新与撤销策略（001 已知限制）。
- 修改 A 维护的设计系统、公共壳、导航守卫与公共组件；不改动主题、全局布局。

## 2. 现状对齐

### 后端

- Spring Boot 3.3.5 / Java 17 目标，MyBatis-Plus、Flyway、Spring Security、springdoc 已在 `pom.xml`。
- `common/`：`ApiError`、`GlobalExceptionHandler`（422 校验/非法参数/500）、`SecurityConfig`（CORS、STATELESS、放行 `/health` 与文档）、`HealthController`。
- 现有测试仅 `HealthControllerTest`，用 `standaloneSetup` MockMvc，不加载 Spring 上下文、不依赖数据库。
- 模块根包 `auth / user / guide / teaching` 已建；分层子包待本阶段落地。

### 契约（`contracts/openapi.yaml`）

- 已有：`/health`、`/auth/register`、`/auth/login`、`/auth/logout`、`/users/assignable`、012 图示上传。
- 已有 Schema：`AuthUser`（`id` ULID、`username`、`displayName` 可空、`accountType`、`permissions`）、`AuthSession`、`PermissionBit`、`ApiError`、`AssignableUser`。
- 缺口：002 的管理员列表/权限更新、003 的提取/发布/列表/详情，以及对应 Schema 尚未进契约。

### 前端

- 认证适配器已抽象：`api/auth.ts` 按 `VITE_AUTH_ADAPTER` 切换 `mockAuth` / `httpAuth`；`httpAuthService` 已调用 `openapi-fetch` 的 register/login/logout；`stores/session.ts` 凭据仅存内存。
- `router/access.ts` 已按账号类型与权限位计算导航、默认入口、`canAccess`、角色标签。
- `UserManagementView.vue`、`GuideManagementView.vue` 目前调用 `mocks/workspace.ts` 的 `workspaceMock`；页面结构、四态、键盘可访问性由 A 模板提供，接线时只替换数据来源与错误处理。
- 契约类型由 `pnpm gen:api`（openapi-typescript）生成，前端不手写接口类型。

## 3. 契约缺口（先更新契约，再实现）

> 路径相对 `/api`；错误体统一 `{ code, message, details }`。下列 operation/Schema 提交 A 评审后与代码同批更新。

| Spec | Operation | 方法 | 路径 | 权限 | 成功 / 关键错误码 |
| --- | --- | --- | --- | --- | --- |
| 002 | `listAdminUsers` | GET | `/users` | 管理员 | 200 用户分页；401；403 `FORBIDDEN` |
| 002 | `updateUserTags` | PATCH | `/users/{id}/tags` | 管理员 | 200 更新后用户；401；403；404 `NOT_FOUND`；422 `VALIDATION_FAILED`（非法组合/管理员账号，原子更新） |
| 003 | `extractGuide` | POST | `/guides/extract` | 管理员 | 200 候选标签体系；401；403；422 |
| 003 | `publishGuide` | POST | `/guides` | 管理员 | 201 已发布指南；401；403；422 |
| 003 | `listGuides` | GET | `/guides` | 登录用户 | 200 列表（空数组）；401 |
| 003 | `getGuide` | GET | `/guides/{id}` | 登录用户 | 200 详情；404 `NOT_FOUND`；401 |

新增 Schema（草案）：

- `AdminUserSummary`：`id`、`username`、`displayName`(可空)、`accountType`、`permissions[]`、`createdAt`；不含哈希。
- `AdminUserPage`：`{ items, total, page, pageSize }`。
- `UpdateTagsRequest`：`permissions: PermissionBit[]`。
- `GuideSummary`：`id`、`name`、`version`、`used`、`createdBy`、`createdAt`、`summary`（列表不返回全文）。
- `GuideDetail`：在 `GuideSummary` 基础上含 `content`、`tags[]`；不返回原始文件地址/二进制。
- `ExtractGuideRequest`：`content: string`；`ExtractGuideResponse`：`tags: string[]`。
- `PublishGuideRequest`：`name`、`version`、`content`、`tags[]`、`sourceFileName?`(不持久化文件地址)。

## 4. 后端设计草案

### 4.1 包结构（按 `architecture.md` §2.4）

```
modules/auth/{controller,application,domain,repository,dto,entity}
modules/user/{controller,application,domain,repository,dto,entity}
modules/guide/{controller,application,domain,repository,dto,entity}
```

- Controller：参数绑定、校验、响应封装，不含业务规则。
- Application：权限校验、事务边界、流程编排。
- Domain：纯规则（权限位互斥、密码校验、标签非空等），不依赖 Spring/MyBatis。
- Repository：MyBatis-Plus Mapper 封装；跨模块不直访对方仓储。
- DTO/Entity：Controller 不直接返回 PO。

### 4.2 认证（001）

- 实体 `User`：`id char(26)` ULID、`username varchar(64)` 唯一（去首尾空白比较）、`displayName varchar(64) null`、`passwordHash varchar(255)`、`accountType varchar(16)`（`normal`/`admin`）、`permissions`（存储方式见第 7 节）、`createdAt`、`updatedAt`。
- `AuthService`：
  - `register`：校验用户名/密码非空；用户名去空白后查重，重复 `409 ACCOUNT_TAKEN`；BCrypt 哈希；创建 `normal` 用户、空权限位；返回 `AuthUser`。
  - `login`：按用户名取用户，恒定时间比较密码；失败统一 `401 INVALID_CREDENTIALS`，不回显密码；成功签发 JWT 并返回 `AuthSession`。
  - `logout`：记录退出动作；本期为无状态 JWT，服务端不维护吊销名单（001 已知限制）。
- `JwtTokenProvider`：签发/解析 `accessToken`（subject=用户 ULID，携带 `accountType`、`permissions`）；密钥与有效期来自 `JWT_SECRET` 配置。
- `JwtAuthenticationFilter`：解析 Bearer 令牌，注入当前用户到安全上下文；无效/过期令牌按 401 处理。
- 安全链：放行 `/auth/register`、`/auth/login`、`/health`、文档；其余 `authenticated`；管理员接口在应用服务/策略层判定 `accountType=admin`。

### 4.3 用户与权限位（002）

- `UserAdminService`：
  - 列表：返回全部用户摘要，不含哈希；空结果 200 + 空 `items`。
  - 更新权限：先按 ID 查用户，不存在 `404`；目标为管理员 `422`（或 403，口径以 Spec BR-05 为准）；校验组合合法性（允许：空集、`{student}`、`{teacher}`、`{expert}`、`{teacher,expert}`）；非法/未知位 `422` 且原权限位不变（原子更新）；合法则整体替换并返回更新后摘要。
- 领域规则 `PermissionPolicy`：互斥组合判定，纯函数，供单元测试。
- 鉴权：非管理员访问管理接口 `403 FORBIDDEN`；未认证 `401`。

### 4.4 指南（003）

- 实体 `Guide`：`id char(26)` ULID、`name`、`version`、`content`、`tagsJson`、`used`(0/1)、`createdBy`、`createdAt`。
- `GuideService`：
  - 提取预览：依据指南文本产出候选标签体系（本期为确定性/规则式提取，不接外部模型；具体算法见第 7 节）。
  - 发布：名称/版本/全文/标签体系任一为空或不可解析 → `422`，不产生半成品；原子写入，返回 `GuideDetail`。
  - 列表：登录用户可见，返回摘要与 `used` 标记；空数组 200。
  - 详情：不存在 `404`；返回全文与标签体系，不返回原始文件地址。
  - 无更新/删除接口；`used` 由任务引用侧置位（004 职责，本阶段只保留字段与只读语义）。

### 4.5 迁移草案（待契约/评审后落成 Flyway）

- `V2__platform_user.sql`：`user` 表 + `username` 唯一索引（ULID 主键，D-01）。
- `V3__platform_guide.sql`：`guide` 表。
- 版本顺序以实际合入为准；迁移可回放、不含手工 DDL。

## 5. 前端接线草案（复用 A 模板）

- 新增 `api/users.ts`（管理员列表、更新权限）、`api/guides.ts`（提取、发布、列表、详情）；类型来自生成的 `schema.d.ts`，不手写。
- 新增/补齐 `stores/user.ts`、`stores/guide.ts`（按 `access.ts` 口径）。
- `UserManagementView.vue`：`workspaceMock.listUsers / updateUserPermissions` 替换为 `users.ts` 真实接口；保留加载/成功/空/错误四态、编辑中与失败反馈；错误码映射到字段/提示。
- `GuideManagementView.vue`：`workspaceMock.listGuides / extractGuideTags / publishGuide` 替换为 `guides.ts`；保留导入表单、提取/发布状态与详情只读展示。
- 认证：001 前端已由 A 模板完成；后端就绪后把 `VITE_AUTH_ADAPTER=api` 联调；mock 适配器保留用于离线演示。
- 不改动 `mocks/workspace.ts` 中 B 侧（004/005/012）仍在使用的方法。

## 6. 测试计划（TDD）

- **领域纯单测**：权限位互斥组合（合法 5 组、学生+教师/学生+专家非法、未知位）；用户名/密码非空校验；指南标签非空。
- **应用服务 Mockito 测试**：
  - 001：重复注册 409；错误凭据 401 且不发令牌；注册用户为空权限位；响应不含哈希。
  - 002：非管理员 403；不存在用户 404；管理员账号拒绝变更；非法组合 422 且原权限位不变；合法替换成功。
  - 003：空名称/版本/标签 422 且不入库；发布后列表与详情一致；不存在详情 404；普通用户调用发布/提取 403。
- **Controller MockMvc**：HTTP 映射、状态码、错误体结构、敏感字段缺省。
- **前端**：适配器错误映射、视图四态与权限控件的 Vitest 用例（沿用既有 `*.spec.ts` 风格）。
- 测试 `@DisplayName` 注明 Spec 与 AC。

## 7. 待确认项（提交 A / 项目组评审）

1. **权限位存储**：`user.permissions` 逗号分隔字符串列 vs `user_permission` 关联表（D-06 遗留）；阶段 1 倾向逗号分隔列，简单且与当前契约数组一一映射。
2. **指南标签体系 JSON 结构**：纯 `tags: string[]` 还是带一级/二级/子类型的嵌套结构（需与 B 侧标签口径对齐）。
3. **JWT 细节**：签名算法、有效期、是否刷新；`JWT_SECRET` 走环境变量；无状态退出的吊销边界。
4. **初始管理员**：首个 `admin` 账号如何生成（迁移种子、配置初始化，还是注册后手工提权）；其用户名/密码策略。
5. **密码策略**：最小长度与允许字符范围；BCrypt 强度。
6. **指南提取算法**：本期规则式提取的标签来源与解析规则；文件格式（txt/md/docx/pdf）支持边界。
7. **002 列表分页**：`/users` 是否强制分页（统一 `page/pageSize`），还是本期返回全量。

## 8. 风险与阻塞

- **工具链（阻塞测试执行）**：当前 shell PATH 未配置 `java` / `mvn` / `pnpm`；`frontend/node_modules` 未安装；本机无 Docker/MySQL。JDK 25 位于 `~/.jdks/openjdk-25.0.2`，`.m2` 无 Spring Boot 依赖缓存。阶段 1 代码与测试可先落地，但 `mvn test` / `pnpm test` / `pnpm build` 在本机跑不起来，验收记录须如实标“未运行”；开工前需先补全后端构建工具链与前端依赖，或在具备环境的机器上执行门禁。
- 契约未评审前，后端 DTO 与前端类型不固化，避免返工。
- B 侧标签/关系共享规则未定稿，指南标签结构需与 B 对齐，不复制第二套口径。
- 002/003 页面接线必须复用 A 模板；发现模板缺状态/组件时先与 A 约定扩展方式。

## 9. 步骤清单

- [x] 阅读 001/002/003 最新 Spec、契约、现有后端骨架与前端模板；对齐 D-01/D-02/D-03/D-05。
- [x] 输出阶段 1 计划与契约缺口清单（本文件）。
- [x] 契约补 002/003 operation 与 Schema（C 起草，提交 A 评审）；`frontend/src/api/schema.d.ts` 已用 `pnpm gen:api` 生成并校验。
- [x] 001：用户实体/仓储、密码哈希、JWT 签发与过滤器、认证接口与测试。
- [x] 002：权限位领域规则、管理员列表/更新接口与测试；`UserManagementView` 接线。
- [x] 003：指南实体/仓储、提取/发布/列表/详情接口与测试；`GuideManagementView` 接线。
- [x] 测试与构建：合并最新 main 后 `mvn test` 129 tests 全部通过、`pnpm test` 72 条全部通过、`pnpm build` 通过、`pnpm gen:api` 与最新契约一致。
- [x] 验收证据补充：002 BR-06 与重复权限位校验由 A 的 PR #10 在 main 上落地（`CurrentUserLoader` + `DatabaseCurrentUserLoader` + `JwtAuthenticationFilterTest`）；本分支合并最新 main 时采用该实现并删除重复的 `UserCurrentUserLoader*`。C 侧保留退出日志、405 不支持方法处理、002/003 页面加载/空/失败/保存失败测试；并在专用 MySQL 验证库完成 Flyway V1–V5、HTTP 冒烟 33/33、BR-06 实时性、003 AC-05 任务引用 used、Edge E2E 18/18、纯键盘 E2E 20/20；回填 Spec 001–003 验收证据。

## 10. 进度与结果

- 已完成：阶段 1 C 侧 001/002/003 后端实现、契约补充、前端 002/003 接线、Flyway V2/V3，以及合并最新 main 后的 C 侧补充修复与验收证据。
- 已验证（2026-12-31，合并最新 main `6d5c3f4` 后复跑）：后端 `mvn test` 129 tests 全部通过（JDK 17.0.21.1 + Maven 3.9.9；受限沙箱运行 Mockito 需 `-Djdk.attach.allowAttachSelf=true`）；前端 `pnpm test` 13 文件 72 条全部通过、`pnpm build` 通过。真实联调证据（C 在 main@9222f7b + C 改动、A 在 3de40aa）见 `logs/2026-12-31-1440-C-deepseek-harness-stage1-acceptance.md`。
- 遗留：Spec 001–003 状态保持 main 上的“已确认（2026-12-26）”，最终验收由 A/用户确认；指南损坏文件二进制解析不在阶段 1 契约范围；014–016 留待阶段 3/4；契约与实现待 A 评审确认。

## 11. 落地口径（2026-12-27 已实现，提交 A 评审）

- 第 7 节待确认项按如下默认落地：权限位存储为 `user.permissions` 逗号分隔列；指南标签为 `guide.tags_json` 存 `string[]`；JWT 用 HS256 + `JWT_SECRET` + 24h、无状态退出（001 已知限制）；初始管理员由启动引导 `AdminInitializer` 生成（用户名默认 `admin`；`ADMIN_PASSWORD` 由环境变量或仓库根 `.env` 提供，PR #11 已移除默认值并强制 ≥12 位、拒绝旧演示密码 `LegalArg2026`；`JWT_SECRET` ≥32 字节）；密码策略为非空（对齐契约 minLength=1）；指南提取为规则式词表匹配；`GET /users` 返回全量（Spec 原文「全部用户」，不分页）。
- 结构偏离计划 §4.2：`User` 聚合根（实体/仓储/`PermissionPolicy`）落在 `user` 模块，`auth` 依赖 `user`，避免 auth↔user 循环依赖。

## 12. 验收闭环记录（2026-12-31，合并最新 main 后）

- 合并 main `6d5c3f4`：BR-06 冲突处采用 A 的 `CurrentUserLoader` / `DatabaseCurrentUserLoader` 与过滤器测试，删除本分支重复的 `UserCurrentUserLoader*`；保留 C 侧：`AuthService.logout(CurrentUser)` 退出日志、`HttpRequestMethodNotSupportedException` → 405、`AuthControllerTest` 退出用例、`GuideControllerTest` 405 用例，以及 002/003 页面四态测试。
- 真实环境验证（2026-12-31，C 在 main@9222f7b + C 改动上）：专用 MySQL 验证库 `legalarg_stage1_verify`（不动原有库，验证后已 DROP）；Flyway V1–V5 成功；HTTP 冒烟 33/33；BR-06 同一旧 token 403→200→403、删除用户后 401；003 AC-05 经 B 的 004 任务创建 201 → used=true、写方法 405；Edge 正常 E2E 18/18、纯键盘 E2E 20/20（含可见焦点）。A 另在 3de40aa 上完成同类真实联调。
- 合并后复跑：后端 `mvn test` 129 tests 全部通过；前端 `pnpm test` 72 tests 全部通过、`pnpm build` 通过。
- 说明：Spec 001–003 状态保持 main 的“已确认（2026-12-26）”；C 侧验收证据已补入验证映射与验收记录，最终验收由 A/用户确认。详见 `logs/2026-12-31-1440-C-deepseek-harness-stage1-acceptance.md`。

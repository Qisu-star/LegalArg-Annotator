# 2026-12-27 15:05 — [001/002/003] 阶段 1 C 侧平台基础后端与前端接线

- 填写人：徐若楠（C）/ DeepSeek Harness
- 分支 / 提交：feat/stage1-platform-auth-user-guide-c
- 关联 Spec / AC：specs/platform/001-account-auth-and-navigation.md（AC-01/02/03）、002-user-permission-management.md（AC-01~07）、003-guide-management.md（AC-01~07）
- 完成内容：
  - 契约：补充 002 `GET /users`、`PATCH /users/{id}/tags` 与 003 `POST /guides/extract`、`POST /guides`、`GET /guides`、`GET /guides/{id}`，及 AdminUserSummary / UpdateTagsRequest / GuideSummary / GuideDetail / ExtractGuideRequest / ExtractGuideResponse / PublishGuideRequest 等 Schema（C 起草，待 A 评审）。
  - 001 认证后端：BCrypt 密码哈希、恒定时间凭据校验、JWT 签发/过滤器、401/403 入口与拒绝处理器、注册/登录/退出接口；启动引导初始管理员。
  - 002 用户权限后端：PermissionPolicy 互斥规则、管理员列表/权限位更新接口（原子更新、管理员账号拒绝变更）。
  - 003 指南后端：规则式标签提取、原子发布、列表（摘要）/只读详情。
  - Flyway：V2__platform_user.sql（user 表）、V3__platform_guide.sql（guide 表）。
  - 前端：新增 api/users.ts、api/guides.ts、stores/user.ts、stores/guide.ts；UserManagementView、GuideManagementView 由 workspaceMock 切换为真实接口（指南列表摘要 + 详情按需拉取）。
  - 测试：后端领域/服务/控制器与前端视图测试按 TDD 编写。
- 验证：未运行。本机 PATH 无 java/mvn，前端 node_modules 未安装且无网络（无法 pnpm install / gen:api），因此 `mvn test`、`pnpm test`、`pnpm build` 均未执行；`schema.d.ts` 为手动同步（等价 `pnpm gen:api` 输出）。
- 遗留 / 下一步：
  - 待 A 评审：契约 002/003、第 7 节待确认项的口径决策（权限位逗号分隔列、指南标签 string[]、JWT HS256/24h/无状态退出、初始管理员 admin/LegalArg2026、密码非空、规则式提取、/users 全量不分页）。
  - 结构偏离：User 聚合根（实体/仓储/PermissionPolicy）落在 user 模块，auth 依赖 user（避免 auth↔user 循环依赖，较计划 §4.2 调整）。
  - 补全工具链后跑 `mvn test` / `pnpm test` / `pnpm build`，回填 Spec 验证映射。
  - 014–016 教学后端与页面接线留待阶段 3/4。

# 2026-12-31 14:40 — [001/002/003] 阶段 1 C 侧验收闭环：权限实时判定、真实 MySQL 与登录联调证据

- 填写人：徐若楠（C）/ DeepSeek Harness
- 分支 / 提交：fix/stage1-c-acceptance
- 关联 Spec / AC：specs/platform/001-account-auth-and-navigation.md（AC-01~10）、002-user-permission-management.md（AC-01~08）、003-guide-management.md（AC-01~08）
- 完成内容：
  - 修复 002 BR-06：`JwtAuthenticationFilter` 解析令牌后按用户 ID 调用 `CurrentUserLoader` 从数据库读取最新账号类型/权限位（新增 `UserCurrentUserLoader`）；用户不存在视为未认证。
  - 修复 001 退出记录：`AuthService.logout(CurrentUser)` 记录退出日志，`AuthController` 传入当前用户；仍为无状态 JWT，不引入吊销列表。
  - 新增/修改测试：`JwtAuthenticationFilterTest`、`UserCurrentUserLoaderTest`、`AuthControllerTest` 退出用例、指南 405 用例；前端补齐 `UserManagementView`/`GuideManagementView` 加载/空/失败/保存失败测试。
  - 验收证据：真实 MySQL 8.0.46 专用验证库 `legalarg_stage1_verify`（不动原有 `lab*` 库）上 Flyway V1–V5 迁移成功；33 项真实 HTTP 冒烟全部通过；BR-06 真实库 4 项验证通过；003 AC-05 经 B 的 004 任务创建验证（used=true，DELETE/PUT/PATCH 405 且数据未变）；真实 Edge 端到端（`VITE_AUTH_ADAPTER=api`）18/18；纯键盘 E2E 20/20（含可见焦点与键盘发布指南）。
  - 其他：`HttpRequestMethodNotSupportedException` 统一返回 405；合并最新 main（含 B 的 PR #9 `9222f7b`）后复跑全部测试与联调；回填 Spec 001/002/003 验证映射与验收记录、`specs/README.md` 状态、本计划。
- 验证：
  - 后端 `mvn test`（JDK 17.0.21.1 + Maven 3.9.9，`-DargLine=-Djdk.attach.allowAttachSelf=true`，最新 main + 本次改动）：127 tests，Failures 0，Errors 0，BUILD SUCCESS。
  - 前端 `pnpm test`（Node 24.22.3 + pnpm 11.28.5）：11 个测试文件、54 条全部通过；`pnpm build`（vue-tsc --noEmit && vite build）通过；`pnpm gen:api` 与最新契约一致。
  - 真实环境：Flyway “Successfully applied 2 migrations … now at version v5”（此前 V1–V3 已应用）；HTTP 冒烟 33/33；BR-06 同一旧 token 按库中 account_type normal→admin→normal 返回 403→200→403、删除用户后 401；003 AC-05 任务引用成功；E2E 18/18 + 键盘 E2E 20/20；截图存于执行环境（不随仓库提交）。
- 遗留 / 下一步：
  - 001 验收主责为 A，最终状态待 A 确认。
  - 指南损坏文件二进制解析不在阶段 1 契约范围（契约只接收指南文本与可选源文件名）。
  - 契约 002/003 与待确认口径仍待 A 评审确认。

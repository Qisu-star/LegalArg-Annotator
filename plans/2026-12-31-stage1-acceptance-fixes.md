# 2026-12-31 · 阶段 1 验收问题修复

- 负责人 / Agent：A / DeepSeek Harness
- 分支：`fix/stage1-acceptance`（基于 `origin/main` `9222f7b`）
- 触发：用户确认 Spec 005–007，并要求修复阶段 1 验收中的其他问题；无法独立确认的细节再交流。

## 修复范围

- [x] 确认 Spec 005–007（状态与 `specs/README.md`）
- [x] **JWT 权限快照缺陷（Spec 002 BR-06）**：`JwtAuthenticationFilter` 不再信任令牌内的权限位，改为按 subject 用户 ID 从 `CurrentUserLoader` 读取数据库最新用户与权限；用户不存在则清空认证。补充安全回归测试（权限撤销后旧 token 不保留旧权限、用户不存在 401 行为基础）。
- [x] **重复权限位校验**：`PermissionPolicy.isValid` 拒绝重复权限位（与 OpenAPI `uniqueItems: true` 一致），补测试。
- [x] 临时 MySQL 实例验证 Flyway V1–V5、真实启动与核心 HTTP 链路；成功。
- [x] 更新 Spec 001–003 的验证映射/验收记录（实际跑过的自动化/真实联调证据与仍然未做的集成/人工项）
- [x] 测试、构建、提交 PR，并更新日志。

## 约束

- 不改产品范围；不把缺失的真实集成证据写成已通过。
- 默认管理员密码/JWT secret 涉及本地演示账号与部署约定，先保持可用；若需更改策略先与用户确认。
- 既有权限位组合规则（空集、student、teacher、expert、teacher+expert）不变；只拒绝重复元素。
- 既有 `CurrentUser` 仍保留 id/username/accountType/permissions 四字段，Controller 与 B 模块无需改签名。

## 测试计划

- `JwtAuthenticationFilterTest`：旧 token 权限被数据库最新权限覆盖；查不到用户时认证为空；有效 token 正常注入认证。
- `PermissionPolicyTest`：重复 `teacher`、`teacher,expert` 等被判非法；原有合法组合仍通过。
- 完整 `mvn test`（当前 JDK 25 需 `-Djdk.attach.allowAttachSelf=true -Dnet.bytebuddy.experimental=true`，属于环境参数）、前端 `pnpm test` / `pnpm build`。
- 真实集成：尝试启动独立临时 MySQL；成功则跑迁移、认证/权限/指南/任务/切割接口与 requestId 重放，失败则明确记录环境原因。

## 结果（2026-12-31）

- **Spec**：005、006、007 已更新为“已确认（2026-12-31，用户确认）”，`specs/README.md` 同步；Spec 001–003 验证映射与验收记录回填为实际的自动化/真实联调证据和未执行的人工项。
- **JWT 权限刷新**：新增 `CurrentUserLoader` 端口与 `DatabaseCurrentUserLoader`（user 模块）实现；`JwtAuthenticationFilter` 验签后按 subject 读取数据库当前用户，不存在用户清空认证；`CurrentUser` 不再信任令牌内权限。新增 `JwtAuthenticationFilterTest`（旧 token 被数据库最新权限覆盖、已删除用户不认证）与 `DatabaseCurrentUserLoaderTest`。
- **重复权限位**：`PermissionPolicy.isValid` 拒绝重复元素，`PermissionPolicyTest` 新增 3 个重复组合断言；既有合法/非法组合用例仍通过。
- **后端自动化**：当前 JDK 25.0.2、Maven 3.9.16，配合 `-Djdk.attach.allowAttachSelf=true -Dnet.bytebuddy.experimental=true` 运行 `mvn test`：**125 tests，0 failures，0 errors**（修复前 120，新增 5 条：过滤器 2、加载器 2、权限重复 1）。
- **前端自动化**：`pnpm run test`：11 files / 48 tests 通过；`pnpm run build` exit 0。
- **真实集成证据**：在本仓库 `.spike` 中用本机 MySQL 8.0.46 启动独立临时实例（3308，临时库 `legalarg_acceptance`，不改 MySQL80 服务与既有库），后端以该库启动（18080），Flyway V1–V5 全部 success；真实 HTTP 脚本通过 34 项检查：注册/登录、管理员列表、普通用户 403/未认证 401、授予 expert、重复权限位 422、管理员修改 422、assignable 专家资格、指南 extract/publish/list/detail、txt 文书导入、裁判理由提取、创建任务与指南 used=true、我的任务/管理员任务管理、切割草稿/提交/requestId 重放、全部提交后 `pending_adjudication`。数据库计数：1 task、2 cutting_versions（重放未新增）、2 cutting_units、2 request_idempotency rows、guide.used=1。
- **真实浏览器证据**：以 `VITE_AUTH_ADAPTER=api`、`VITE_API_BASE_URL=http://127.0.0.1:18080/api` 临时构建并 preview；无头 Edge 真实登录 admin 进入 `/tasks`、打开 `/users`（含真实用户与专家标签）、`/guides`（真实已使用指南与详情），普通用户登录 `/my-tasks` 显示真实任务、打开 `/tasks/new` 显示真实指南版本。临时后端/MySQL 进程与数据目录已停止/清理。
- **未独立确认、保留给用户/团队的事项**：本地演示默认管理员 `admin / LegalArg2026` 与默认 JWT secret 仍在配置中（建议生产/共享环境必须用环境变量覆盖；是否强制删除默认值需用户确认，以免影响本地演示说明）；真实浏览器退出菜单/刷新重登与完整键盘/读屏人工走查未执行；008/009、010–012 不在阶段 1。

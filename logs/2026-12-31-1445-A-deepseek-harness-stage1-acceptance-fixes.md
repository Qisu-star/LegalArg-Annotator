# 2026-12-31 14:45 — [001–007] 阶段 1 验收问题修复与真实联调

- 填写人：A / DeepSeek Harness
- 分支 / 提交：fix/stage1-acceptance / 本次提交（fix(auth): 修复权限实时判定并补齐阶段1验收证据）
- 关联 Spec / AC：002 BR-06（权限位变更下一次请求生效）；001 AC-01–AC-10、002 AC-01–AC-08、003 AC-01–AC-08 验收记录回填；005–007 状态确认；004–007 真实联调覆盖
- 完成内容：
  - 用户确认 Spec 005、006、007；更新三份 Spec 头部与 `specs/README.md` 状态表为“已确认（2026-12-31，用户确认）”。
  - **JWT 权限快照修复**：新增 `common.security.CurrentUserLoader` 端口与 `modules.user.application.DatabaseCurrentUserLoader` 实现；`JwtAuthenticationFilter` 验签后按 subject 用户 ID 读取数据库最新用户、账号类型与权限位，用户不存在则清空认证；`CurrentUser` 注释同步。保留既有 token 结构与 `CurrentUser` 字段，不需 C/B 业务模块改签名。
  - **重复权限位校验**：`PermissionPolicy.isValid` 拒绝重复元素（与契约 `uniqueItems: true` 一致）；正常合法组合保持不变。
  - 新增 `JwtAuthenticationFilterTest`（2）、`DatabaseCurrentUserLoaderTest`（2）、`PermissionPolicyTest` 重复组合断言（1），共新增 5 条后端测试。
  - 回填 Spec 001–003 验证映射与验收记录（区分自动化通过、真实联调通过与未执行的人工走查）；更新 `specs/README.md` 的仓库/阶段状态说明与验收命令段。
  - 新增计划 `plans/2026-12-31-stage1-acceptance-fixes.md`。
- 验证：
  - 后端 `mvn test`（JDK 25.0.2 + Maven 3.9.16，release 17；需 `-DargLine="-Djdk.attach.allowAttachSelf=true -Dnet.bytebuddy.experimental=true"` 让 Mockito 自附加）：**125 tests，0 failures，0 errors，0 skipped**。
  - 前端 `pnpm run test`：**11 files / 48 tests 通过**；`pnpm run build`：exit 0。
  - **真实数据库/HTTP 联调**：使用本机 MySQL 8.0.46 二进制在 `.spike` 启动独立临时实例（127.0.0.1:3308，临时库 `legalarg_acceptance`，不触碰本机 MySQL80 服务/3306）；后端以该库启动在 18080。Flyway V1–V5 全部 `success=1`，初始管理员生成成功。真实 HTTP 脚本 34 项检查全部通过：注册/登录、管理员用户列表、普通用户越权 403/未认证 401、授予 expert、重复权限位 422、管理员修改 422、`GET /users/assignable`、指南 extract/publish/list/detail、真实 txt 文件导入、裁判理由提取、创建任务（真实事务、裁定者兼标注员 warning、指南 used=true、多角色成员）、`/tasks/mine` 与 `/tasks` 分页/筛选、切割草稿保存、两用户提交、全部提交后 `pending_adjudication`、同 requestId 重放同版本。数据库计数：1 task、2 cutting_versions（重放未新增）、2 cutting_units、2 request_idempotency rows、guide.used=1。
  - **真实浏览器联调**：临时以 `VITE_AUTH_ADAPTER=api`、`VITE_API_BASE_URL=http://127.0.0.1:18080/api` 构建并 preview；无头 Edge 真实登录 admin 进入 `/tasks`（显示真实任务）、`/users`（真实用户/专家标签）、`/guides`（真实已使用指南/只读详情）；普通用户 `accept_a_*` 登录 `/my-tasks`（显示真实任务与角色），打开 `/tasks/new`（加载真实指南版本）。临时后端/MySQL 与 `.spike` 数据目录已停止并清理，源码的默认 mock 配置未改变。
  - `git diff --check` exit 0。
- 遗留 / 需确认：本地演示默认管理员 `admin / LegalArg2026` 与默认 JWT secret 仍在配置中；已保留以免影响既有本地演示，是否强制改为必须环境变量覆盖需用户确认。真实浏览器退出菜单/刷新重登与完整键盘/读屏人工走查未执行；008/009、010–012 不在阶段 1 范围。修复后阶段 1 可进入最终验收/合并流程。

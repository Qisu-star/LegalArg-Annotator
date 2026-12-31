# 2026-12-31 19:00 — [001/002/003] 阶段1 PR #17 合并后的 main 编译修复

- 填写人：徐若楠（C）/ DeepSeek Harness
- 分支 / 提交：fix/stage1-c-acceptance / 本次提交
- 关联 Spec / AC：001–003（阶段 1 验收收尾与回归）
- 背景 / 发现：
  - PR #17 以较早的 head `e542e93` 合入 `main`（合并提交 `6805822`）；该合并带回了已被替代的 `UserCurrentUserLoader`（实现旧签名 `load(String)`），而 main 的 `CurrentUserLoader` 已是 A 的 `loadById(String)` 版本 → **main 上 `mvn test` 编译失败**（`UserCurrentUserLoader` 未实现 `loadById`，2 errors）。
  - 本分支 `196acc4` 已采用 A 的 `CurrentUserLoader` / `DatabaseCurrentUserLoader` 与过滤器测试，并删除重复的 `UserCurrentUserLoader` / 测试；同时把 Spec 001–003 验收证据回填到 main 的版本（状态保持“已确认”）。
- 完成内容：
  - 保留清理：删除重复加载器文件，采用 A 的 BR-06 实现；C 侧退出日志、405 处理、前端四态测试等增量保留；Spec / 计划 / 日志与 main 验收口径对齐。
  - 验证 main（`6805822`）：`mvn test` 在 compile 阶段失败（`UserCurrentUserLoader` 未实现 `loadById`，2 errors）——需后续修复 PR。
  - 验证本分支（`196acc4`）：后端 `mvn test` **129 tests，0 failures，0 errors**；前端 `pnpm test` **13 文件 / 73 tests 通过**；`pnpm build` 通过。
- 遗留 / 下一步：
  - 需从 `fix/stage1-c-acceptance` 向 `main` 建后续 PR 并合并，以恢复 main 可构建（当前 main 不可构建）。
  - PR #17 已合并，不是本次新提交；新 PR 仅包含 8 个文件的清理 / 文档差异。
  - 阶段 2 C 教学准备在 `docs/stage2-c-teaching-prep`（`fec12d7`），待 main 修复后评审合并。

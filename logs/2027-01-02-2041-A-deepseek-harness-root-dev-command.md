# 2027-01-02 20:41 — [工程] 根级 `pnpm dev` 一键启动脚本（保留原分别启动命令）

- 填写人：A / DeepSeek Harness
- 分支 / 提交：`chore/root-dev-command`（基于 `main` `6bbb327`）/ `b2288b6`；PR #26：<https://github.com/Qisu-star/LegalArg-Annotator/pull/26>
- 关联 Spec / AC：工程脚本（无业务 Spec 变更；对应 README 快速开始）
- 完成内容：
  - 新增根 `package.json`：`dev`（`node scripts/dev.mjs`）、`dev:db`（`docker compose up -d`）、`dev:api`（`cd backend && mvn spring-boot:run`）、`dev:web`（`cd frontend && pnpm dev`）。
  - 新增零依赖 `scripts/dev.mjs`：检查根 `.env` 并提示 `VITE_AUTH_ADAPTER=api`；默认 `docker compose up -d` 并等待 `legalarg-mysql` healthy（`--skip-db` 可跳过）；并发启动后端与前端，日志分别加 `[api]`/`[web]` 前缀输出到同一终端；缺 `frontend/node_modules` 时先 `pnpm install`；8080/5173 已有监听时跳过重复启动；轮询 `http://127.0.0.1:8080/api/health` 后打印就绪；`Ctrl+C` 终止后端/前端进程树（Windows `taskkill /T /F`），MySQL 容器保持运行。
  - `README.md`「快速开始」追加“一键启动（可选，原分别启动步骤保留）”：仓库根执行 `pnpm dev`（或 `npm run dev`）；步骤 1–4 的分别启动命令原样保留。
  - 相比此前 `.spike/start-dev.ps1`（ignored、依赖 Windows 脚本）：根级 `pnpm dev` 跨平台、零依赖、无需另开窗口，日志同屏；未修改后端/前端/契约/迁移。
- 验证：
  - `pnpm run` 能列出 `dev` / `dev:db` / `dev:api` / `dev:web` 四个脚本。
  - 实测入口 `node scripts/dev.mjs`（`pnpm dev` 调用的同一脚本；MySQL 容器已由用户启动并 healthy）：输出 `[dev] MySQL 已就绪（127.0.0.1:3307）`、`[web] VITE v5.4.21 ready in 419 ms`、`[api] Successfully applied 9 migrations`、`[api] Started LegalArgAnnotatorApplication in 7.846 ...`、`[dev] 后端就绪：http://localhost:8080/api/health`；约 7 秒内 `http://127.0.0.1:8080/api/health` 与 `http://127.0.0.1:5173/` 均返回 200；日志见 ignored `.spike/dev-test.out.log` / `.spike/dev-test.err.log`。
  - 测试后终止脚本进程树，确认 8080/5173 监听释放、`legalarg-mysql` 仍 healthy、`3307` 保持；测试期间 fresh DB 完成 Flyway V1–V9 迁移并初始化管理员（当前 `.env` 的 `ADMIN_USERNAME`/`ADMIN_PASSWORD`）。
  - 未自动化项：在真实交互终端按 `Ctrl+C` 的停止路径未单独自动化（与测试所用同一 `killTree` 逻辑；测试使用 `taskkill /T /F` 释放端口）；`pnpm dev --skip-db` 与 `pnpm dev:api`/`dev:web` 未单独实测（参数/脚本路径与实测入口一致）。
- 遗留 / 下一步：
  - 待评审合并 PR #26；此前 ignored 的 `.spike/start-dev.ps1` 可继续保留作备用，不需要提交。
  - 合并后 README 的快速开始提供两种方式：根目录 `pnpm dev` 一键启动（默认），以及原步骤 1–4 的分别启动。

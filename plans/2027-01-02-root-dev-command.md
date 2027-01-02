# 根级一键启动脚本计划（2027-01-02）

## 目标

让本地开发启动像 `npm run dev` 一样简单：仓库根目录执行 `pnpm dev` 即可同时启动 MySQL 容器、后端与前端；同时保留 README 中原有的分别启动步骤。

## 范围

- 新增根 `package.json`：`dev`（`node scripts/dev.mjs`）、`dev:db`、`dev:api`、`dev:web`。
- 新增零依赖 `scripts/dev.mjs`：
  - 检查根 `.env` 存在并提示 `VITE_AUTH_ADAPTER=api`；
  - 默认 `docker compose up -d` 并等待 `legalarg-mysql` healthy；`--skip-db` 可跳过；
  - 并发启动后端（`mvn spring-boot:run`）与前端（`pnpm dev`，缺 `node_modules` 时先 `pnpm install`）；
  - 日志加 `[dev]`/`[api]`/`[web]` 前缀输出到同一终端；
  - 8080/5173 已监听时跳过重复启动；
  - 轮询 `/api/health` 后打印就绪地址；
  - `Ctrl+C` 终止后端/前端进程树，MySQL 容器保持运行。
- README「快速开始」追加“一键启动（可选）”，原步骤 1–4 保留。
- 不修改后端、前端、契约或迁移。

## 验证

- `pnpm run` 能识别 4 个脚本；
- 实测 `node scripts/dev.mjs`（即 `pnpm dev` 调用的同一脚本）：MySQL 容器已健康；后端/前端在约 7 秒内就绪；日志前缀正确；`/api/health` 200、`http://127.0.0.1:5173/` 200；
- 测试后停止后端/前端并确认 8080/5173 释放、MySQL 仍 healthy；测试期间 fresh DB 完成 Flyway V1–V9 并初始化管理员。

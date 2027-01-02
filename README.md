# LegalArg-Annotator

法律论证标注与教学支持系统（软件工程 II 课程项目）。当前已完成平台/任务/标注基础、001–012 后端、014–016 教学模块，以及 A 侧 008–011 工作台、013 论证图示与 012 自动图示导出；Spec 001–016 已标记为已验收（2027-01-02），017 仍为草案。业务功能按 `specs/` 中的 Spec 实现。

## 文档与规范

- 需求、最终设计：`requirements/`（本地文档，不纳入 Git）
- 架构说明：[architecture.md](./architecture.md)
- 开发行为规范：[CLAUDE.md](./CLAUDE.md)、[AGENTS.md](./AGENTS.md)
- 功能 Spec 与覆盖索引：[specs/README.md](./specs/README.md)
- 开发计划：[plans/](./plans/)
- 开发日志：[logs/](./logs/)（说明与索引见 [log.md](./log.md)）
- 前端 UI 设计基线：[design/README.md](./design/README.md)（由 OpenDesign 生成）
- HTTP 契约：[contracts/openapi.yaml](./contracts/openapi.yaml)

## 目录

```text
backend/      Spring Boot 3 + Java 17（Maven）：健康检查与公共基础
frontend/     Vite + Vue 3 + TypeScript + Element Plus：初始前端壳
contracts/    OpenAPI 契约（唯一权威来源）
design/       OpenDesign 生成的 UI 设计基线（设计参考）
specs/        按业务模块组织的功能 Spec
plans/        Agent / 成员的开发计划
logs/         开发日志（每个完成单元一个独立文件）
```

## 环境要求

- JDK **17**（`java.version=17`；请确保 `JAVA_HOME` 指向 JDK 17）
- Maven 3.9+
- Node.js 20+ 与 pnpm（已在 Node 24 / pnpm 11 上验证）
- Docker Desktop（仅用于本地 MySQL 容器）

## 快速开始

1. 准备环境变量：

   ```powershell
   Copy-Item .env.example .env
   # 编辑 .env（不入库）：
   # - 设置 DB_PASSWORD 与 MYSQL_ROOT_PASSWORD（不能留空）；
   # - JWT_SECRET：至少 32 字节的随机串（不能留空或使用示例占位值）；
   # - ADMIN_PASSWORD：至少 12 位，且不能是旧演示密码 LegalArg2026（仅首次无管理员时创建 admin）。
   ```

   MySQL 容器端口仅绑定 `127.0.0.1`，不会暴露给局域网。

2. 启动 MySQL（只容器化数据库）：

   ```powershell
   docker compose up -d
   docker compose ps
   ```

3. 启动后端：

   ```powershell
   cd backend
   mvn spring-boot:run
   ```

   后端上下文路径为 `/api`，健康检查：`GET http://localhost:8080/api/health`。  
   OpenAPI / Swagger UI（springdoc）：`http://localhost:8080/api/swagger-ui.html`。

   > 后端启动时会读取仓库根 `.env`（也接受进程环境变量，环境变量优先）。出于安全，`JWT_SECRET` 和 `ADMIN_PASSWORD` 不再有可用默认值：缺失、过短、示例占位或使用旧演示密码时后端会拒绝启动并提示具体变量。前端 mock 演示账号的 `LegalArg2026` 仅用于本地前端模板，不是后端管理员密码。

4. 启动前端：

   ```powershell
   cd frontend
   pnpm install
   pnpm dev
   ```

   默认 `VITE_API_BASE_URL=http://localhost:8080/api`；前端开发服务器默认 `http://localhost:5173`。  
   Vite 从仓库根目录的 `.env` 读取 `VITE_*` 变量；只改数据库密码不影响前端。

### 一键启动（可选，原分别启动步骤保留）

完成 `.env` 后，在仓库根目录执行：

```powershell
pnpm dev
# 或 npm run dev
```

`pnpm dev` 会依次启动 MySQL 容器（等待 healthy）、后端与前端，并把日志以 `[api]` / `[web]` 前缀输出在同一个终端；看到 `[dev] 后端就绪` 后打开 `http://localhost:5173`。按 `Ctrl+C` 会同时停止后端与前端，MySQL 容器保持运行（需要时执行 `docker compose stop`）。如果数据库用的是已有实例，可加 `--skip-db`：`pnpm dev --skip-db`。也可以按需单独执行 `pnpm dev:db`、`pnpm dev:api`、`pnpm dev:web`；上面步骤 1–4 的分别启动命令仍然适用。

## 首轮 UI：账号与导航（Spec 001）

`frontend/` 已按 Spec 001 交付第一批 UI 模板：

- `/login`、`/register`：登录、注册、加载中、字段/凭据错误；登录凭据只保存在内存，刷新即失效。
- `/my-tasks`、`/tasks`、`/guides`、`/homework`、`/users`：登录后外壳与各角色导航；页面内容为后续 Spec 占位。
- 路由守卫：未登录回登录页并保留原目标；越权回默认入口并显示提示。
- 该批前端**默认使用 mock 认证适配器**（`VITE_AUTH_ADAPTER=mock`），不连接真实后端；后端认证（C 负责）按 [contracts/openapi.yaml](./contracts/openapi.yaml) 中的 `POST /auth/register`、`POST /auth/login`、`POST /auth/logout` 实现后，将 `VITE_AUTH_ADAPTER` 设为 `api` 联调。
- 本地演示账号（密码统一为 `LegalArg2026`）：`user01`（普通用户）、`teacher01`（教师）、`student01`（学生）、`expert01`（专家）、`admin`（管理员）、`teacher02`（教师 + 专家）。这些账号仅存在于前端 mock 内存中，不是数据库数据。
- 设计参考：[design/001-auth-navigation/README.md](./design/001-auth-navigation/README.md)。

## 验证命令（计划基线）

```powershell
# 后端
cd backend
mvn test
mvn package

# 前端
cd frontend
pnpm test
pnpm build
```

说明：后端测试以单元/服务/MockMvc 为主，不依赖数据库；已包含 Flyway `V1`–`V9` 迁移（平台用户/指南、任务、切割/要素/关系标注、裁定与批注、导出与图示上传）及 001–012 后端实现；014–016 教学后端由 C 维护。真实 MySQL 联调可在本地容器或独立临时 MySQL 上按 Spec 验收步骤执行；本阶段真实 MySQL 8 验证记录见 2027-01-02 的 B 阶段 3 日志。

## 当前范围

- 已包含：Spring Boot 后端与统一安全/错误体；001–003 认证、用户权限与指南后端；004–007 任务/标注切割后端；008–012 要素/关系标注、裁定/批注/移交、结果与异步导出后端；A 的 001–005 UI、006/007 切割工作台、008 要素工作台、009 关系工作台、010/011 裁定工作台与打回批注页、013 论证图示（AntV X6 渲染/布局/只读/文本替代/PNG·JPG·SVG 前端渲染导出）与 012 结果/导出页自动图示导出；C 的阶段 3 教学后端与页面接线（014–016）；OpenAPI 契约 0.9.0（001–012 与 014–016）；Flyway V1–V9；Compose MySQL；OpenDesign UI 设计参考。Spec 001–016 已标记已验收（2027-01-02），验收范围与已知限制见各 Spec 及 `specs/README.md`。
- 未包含 / 已知限制：完整键盘与读屏人工走查未执行；真实浏览器鼠标拖拽节点后的布局持久化、要素/关系裁定阶段的手动标签/关系编辑与整份采纳按钮人工操作、专家打回分支、多文书 ZIP 的真实浏览器回归未执行（由领域/组件测试、B 的真实 HTTP 矩阵或单测覆盖）；C 的 014/015 测试尚未接入 B 新增的跨语言共享向量；教学真实链路以 C 日志证据验收，A 未独立复跑；017（跨模块质量约束）仍为草案。默认凭证已移除，本地演示需按快速开始配置 `JWT_SECRET` 与 `ADMIN_PASSWORD`。

## 协作

提交前请阅读 [CLAUDE.md](./CLAUDE.md)（TDD、Git 分支与 commit、`plans/`、`logs/` 单条目日志规则）。首次提交后，后续变更按分支/PR 规范进行。

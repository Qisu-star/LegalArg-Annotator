# LegalArg-Annotator

法律论证标注与教学支持系统（软件工程 II 课程项目）。本仓库当前处于**项目初始化阶段**：已建立前后端骨架、MySQL 本地环境、OpenAPI 契约骨架与 UI 设计基线；业务功能按 `specs/` 中的 Spec 逐步实现。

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
   # 按需修改 .env 中的密码与 JWT_SECRET；.env 不入库
   ```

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

4. 启动前端：

   ```powershell
   cd frontend
   pnpm install
   pnpm dev
   ```

   默认 `VITE_API_BASE_URL=http://localhost:8080/api`；前端开发服务器默认 `http://localhost:5173`。  
   Vite 从仓库根目录的 `.env` 读取 `VITE_*` 变量；只改数据库密码不影响前端。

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

说明：后端当前健康测试使用 standalone MockMvc，不依赖数据库；业务表由后续 Spec 随 Flyway 迁移引入。基础数据表仅包含 `app_metadata`。

## 当前范围

- 已包含：Spring Boot 后端骨架、统一错误体基础、安全/上下文路径/健康接口；Vue 前端骨架；Spec 001 的登录/注册/角色导航/路由守卫 UI 模板（mock 认证）；Compose MySQL；OpenAPI 健康接口与 auth 契约草案；OpenDesign UI 设计参考。
- 未包含：001 的真实后端认证、密码存储与 JWT；002–017 的业务功能；第一版数据库业务表。

## 协作

提交前请阅读 [CLAUDE.md](./CLAUDE.md)（TDD、Git 分支与 commit、`plans/`、`logs/` 单条目日志规则）。首次提交后，后续变更按分支/PR 规范进行。

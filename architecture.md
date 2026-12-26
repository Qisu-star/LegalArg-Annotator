# LegalArg-Annotator 架构说明

文档版本：**v1.1**（开发技术指导）
更新日期：2026-12-21
文档定位：本文件说明项目的**技术选型、工程结构、模块边界与开发运行约定**。功能范围与业务规则以《LegalArg-Annotator 需求文档 v1.1》为准；体系结构视图、详细设计、接口签名与数据设计以《LegalArg-Annotator 设计文档 v1.3》为准。本文件与设计文档不一致时，以设计文档为准并同步修订本文件。

## 变更记录

| 版本 | 日期 | 说明 |
| --- | --- | --- |
| v0.1 | 2026-10-11 | 原型阶段初版（NestJS + TypeScript + Prisma） |
| v1.0 | 2026-12-20 | 对齐需求 v1.0 与设计 v1.2：后端改为 Java 17 + Spring Boot 3 + MyBatis-Plus + Flyway；明确三阶段标注、拼装裁定、专家可选、教学与导出范围；补充工程结构、契约、认证权限、数据、文件存储、测试与本地开发约定 |
| v1.1 | 2026-12-21 | 同步需求 v1.1 与设计 v1.3：普通用户只查看本人参与的任务；管理员任务管理只返回任务元数据与导出记录、不默认导出结果内容；任务结果仅参与者完成后导出最终版本；正式任务不提供删除 |

---

## 一、项目概述

### 1.1 项目背景

LegalArg-Annotator 是软件工程 II 课程小组项目，源于「裁判文书论证结构标注系统」课题，由软件学院与法学院老师课题组合作提出。本轮在课程要求和法学院老师新增需求的基础上进行需求变更与再开发。

标注体系遵循《中文裁判文书说理部分法律论证结构标注与图示指南（v1.2）》；**当需求文档与指南冲突时，以指南为准**。

### 1.2 系统定位

一个 Web 应用，兼具两种身份：

- **裁判文书标注系统**：面向法学研究团队，对裁判文书「裁判理由」部分做论证结构标注、冲突裁定与数据导出。
- **教学辅助系统**：教师发布标注作业与参考答案，学生作答并对答案，教师查看提交人数与正确率。

### 1.3 核心业务能力（与需求 v1.1 对齐）

| 领域 | 能力概要 |
| --- | --- |
| 用户与权限 | 普通用户（注册产生）、师生用户（管理员授予学生/教师/专家权限位）、系统管理员（内置，不参与标注、裁定与教学；只查看任务元数据与导出记录，不默认导出结果内容）。单个用户可拥有多个任务角色；普通用户只看到本人参与的任务。 |
| 指南管理 | 管理员导入指南（自动提取标签体系，可人工调整，填写版本号）；全体用户可查看全文与标签体系，不可下载；已使用指南不可修改或删除，可发布新版本（旧版只读保留）。 |
| 任务管理 | 选择指南 → 导入文书（文本粘贴/Word/PDF 等）→ 智能提取裁判理由并可人工修改 → 分配标注员（至少 2 名）、裁定者（1 名）、专家（可选）→ 创建任务。 |
| 标注流程 | **三阶段**：切割（颗粒度对齐）→ 要素（命题）标注 → 关系标注；每个阶段可独立提交，裁定开始前可重复提交；切割单元与要素 1:1；关系支持 S/A/J/M/I 与嵌套表达式。 |
| 裁定 | 三阶段各一次裁定。裁定制为**拼装式**：以一份为基底、按差异项逐项选择、允许必要编辑，生成裁定版本并记录来源映射；切割阶段一致率最小值须严格超过 80% 才可确认；全部打回可附批注；专家为可选角色，仅在移交后介入。不支持多人裁定。 |
| 结果输出 | 任务完成后仅该任务参与者可查看与导出最终结果（最终裁定版本，含来源映射）；论证图示 PNG/JPG/SVG，标注数据 Excel/JSON；导出后冻结，保留导出记录与指南版本。管理员只查看任务元数据与导出记录、不默认导出结果内容。 |
| 教学 | 命题标注作业、关系标注作业两类；教师在线标注生成参考答案（导入文件列二期）；学生提交后与参考答案对比；教师查看提交人数与正确率；教学数据独立，不计入正式数据。 |
| 二期扩展 | AI 辅助标注（对话面板、可写不可提交、学生作业不可用）与批量创建任务/标注工作组已定义，**本期不实现**。 |

### 1.4 本期范围

**本期实现**：三阶段标注与裁定（含切割）、拼装裁定与来源映射、打回批注、可重复提交、用户与权限、指南管理、结果导出、论证图示、教学模块。

**本期不做**：多人共同裁定、多专家协同、任务进行中人员/文书/标签调整、部分打回、标注员查看裁定过程、正式任务删除、管理员导出全部结果内容、导出再导入、图上拖拽建关系、AI 辅助、批量创建、复杂教学统计、账号找回等。完整范围见需求 v1.1 §8。

---

## 二、架构风格与技术选型

### 2.1 架构风格

采用**分层 + MVC + 模块化单体**，导出与二期 AI 局部采用管道-过滤器：

- 展示层（Vue SPA）→ 应用服务层（Spring MVC Controller + Application Service）→ 领域层（纯 Java 规则）→ 数据访问层（Repository / MyBatis-Plus Mapper）→ 基础设施（MySQL、文件存储）。
- 单进程 Spring Boot 应用，按业务域划分模块；模块间只经应用服务或领域接口调用。
- 不允许微服务拆分与消息中间件依赖（规模不匹配）；导出进度使用进程内队列/线程池，不引入 MQ。
- 前端页面按 MVC 组织：页面只负责渲染与事件，Pinia 承担页面状态，组合式函数/服务负责交互编排。

详细视图与 ADR 见设计文档 v1.3。

### 2.2 技术选型总览

| 层面 | 选型 | 说明 |
| --- | --- | --- |
| 前端构建 | Vite | 开发服务器与打包 |
| 前端框架 | Vue 3 + TypeScript | 组合式 API，`<script setup>` |
| 路由 / 状态 | Vue Router + Pinia | 路由守卫按角色与任务关系控制页面可见性 |
| UI 组件库 | Element Plus | 后台管理型页面与表单组件 |
| 论证图示 | AntV X6 | 自定义节点/边、拖拽、缩放、自动布局、导出 PNG/SVG；布局与关系数据分离 |
| 前端包管理 | pnpm | 锁定版本（lockfile 入仓） |
| 前端代码质量 | ESLint + Prettier | |
| 前端测试 | Vitest + Vue Test Utils | 领域规则镜像、组件与交互测试 |
| 后端语言 | **Java 17** | LTS；Spring Boot 3 要求 Java 17+ |
| 后端框架 | **Spring Boot 3.x** | Spring MVC + Spring Security + springdoc |
| 持久层 | **MyBatis-Plus** | SQL 可控、查询直观；Repository 接口封装 Mapper |
| 数据库 | **MySQL 8** | 字符集 utf8mb4；版本化表结构 |
| 数据库迁移 | **Flyway** | `backend/src/main/resources/db/migration`，迁移脚本入仓 |
| API 契约 | **OpenAPI**（springdoc-openapi 生成） | 唯一契约，写入 `contracts/openapi.yaml` |
| 请求校验 | **Jakarta Validation** | DTO 注解校验；与 OpenAPI 描述同源 |
| 鉴权 | **Spring Security + JWT** | `JwtAuthenticationFilter` + 任务级拦截器/策略 |
| 后端构建 | **Maven** | `pom.xml`；依赖版本锁定 |
| 后端测试 | JUnit 5 + Mockito + MockMvc | 领域纯单测 + 应用服务 Mock 集成测试 |
| 本地数据库环境 | Docker Compose（**仅容器化 MySQL**） | 固定小版本与字符集，消除组内环境差异 |
| 文件存储 | 本地文件目录（可配置，默认 `./data`） | 上传原文与导出产物；后端鉴权后流式下载 |
| 版本控制 | Git | `main` 主干，特性分支 + PR 合入 |
| 契约客户端 | openapi-typescript + openapi-fetch | 前端从 `contracts/openapi.yaml` 生成类型化客户端 |

### 2.3 前端架构

**Vite + Vue 3 + TypeScript**。页面按业务域组织：任务与指南（管理型）、标注工作台（交互密集）、裁定工作台（拼装对比）、教学工作台（管理型）。

目录约定：

```
frontend/src/
  views/        页面组件
  components/   业务组件（SegmentText、ElementList、TagPicker、OperandBasket、RelationList、DiagramView、DiffList、CommentPanel 等）
  domain/       前端规则镜像（标签校验、关系表达式渲染/规范化）
  stores/       Pinia（session、task、annotation、adjudication、teaching、guide、user）
  api/          由 contracts/openapi.yaml 生成的类型化客户端
  router/       路由与守卫
```

约定：

- 前端不直接依赖后端源码；接口类型由契约生成，不手写。
- 前端 `domain/` 只做即时提示（标记刷、关系元数/方向校验等），**最终以后端校验为准**；前后端共享同一组 JSON 测试向量（见 2.9）。
- **论证图示为单向派生**：由要素、关系与布局派生；节点拖拽只修改布局数据，不修改关系；本期不做图上拖拽建关系（二期）。`DiagramView` 不持有业务状态，避免标注与图示不一致。
- 草稿自动保存（服务端草稿 + 网络异常时 `localStorage` 兜底）；撤销/重做采用快照栈（栈深 50，切换文书或提交后清空）。
- 页面切换与路由守卫：未登录跳登录；无权限回退到有权限页面；专家未移交时不能进入裁定工作台。

### 2.4 后端架构

**Java 17 + Spring Boot 3**，模块化单体。按业务域划分模块：`auth`、`user`、`guide`、`task`、`annotation`、`adjudication`、`export`、`teaching`；公共能力放在 `common`。

目录约定：

```
backend/
  src/main/java/com/legalarg/annotator/
    common/        配置、安全、拦截器、异常处理、统一响应、工具
    modules/
      auth/        登录、注册、令牌
      user/        用户查询与权限位管理
      guide/       指南导入、标签体系、版本管理
      task/        任务创建、分配、document_stage 阶段状态
      annotation/  切割、要素、关系标注的草稿与提交
      adjudication/ 开始裁定、差异对齐、拼装、确认/打回/取消/移交、批注
      export/      导出任务、进度、记录
      teaching/    作业、作答、判分、统计
        controller/   Spring MVC 控制器（参数绑定、DTO 校验、响应封装）
        application/  应用服务（权限校验、事务边界、编排）
        domain/       领域规则（纯 Java，不依赖 Spring/MyBatis）
        repository/   数据访问接口与实现（MyBatis-Plus Mapper）
        dto/ entity/  DTO / VO / PO
  src/main/resources/
    db/migration/  Flyway SQL 迁移
    application.yml
  src/test/java/   单元与集成测试
```

依赖规则：

- Controller 只做参数绑定与响应封装，不含业务规则；应用服务编排流程并开启事务（`@Transactional`）；领域层实现标签、关系表达式、一致率、差异对齐、拼装合并、状态机等纯规则，不依赖 Spring、MyBatis、Vue。
- 模块之间禁止直接访问对方的 Repository/Mapper；跨模块协作只经应用服务或领域接口。
- 只有 Repository/Mapper 访问数据库；Controller/领域层不直接使用 Mapper/PO 作为接口返回类型。
- 权限是横切关注点：`JwtAuthenticationFilter` 解析 JWT 并注入当前用户（`@AuthenticationPrincipal` 或自定义参数解析器）；`TaskAccessInterceptor` + `PermissionPolicy` 处理任务级权限（任务创建者 / 标注员 / 裁定者 / 专家、当前阶段、是否移交、是否锁定）。权限规则集中在一处策略表，前端路由守卫复用同一口径。
- **任务可见性与导出（需求 v1.1）**：普通用户的"我的任务"只返回本人参与（含创建）的任务，不提供全量任务列表；系统管理员的任务管理接口 `GET /tasks` 只返回任务元数据与导出记录，不返回文书正文、标注/裁定内容与导出文件，不提供结果内容导出。结果内容只能由任务参与者在任务完成后通过结果页导出最终裁定版本（含来源映射），不暴露其他标注员原始提交；管理员不得进入结果内容页。正式任务不提供删除接口，任何角色不得物理删除任务及其版本、批注、来源映射、导出记录。相关权限由 `PermissionPolicy` 与查询条件双重约束，并在 `PermissionPolicy` 表驱动测试中覆盖。
- 领域事件/异步：导出使用进程内队列（如 `ThreadPoolTaskExecutor` + 任务记录表）处理，进度可查询，不引入 MQ；如果失败可重试。
- 二期扩展点：AI 辅助定义 `AiAssistantPort`（适配器二期实现，领域层不依赖模型 SDK）；批量创建以「工作组」为聚合根，预留表与接口，本期不暴露。

### 2.5 前后端契约与统一约定

以 **OpenAPI** 作为唯一契约：

- 后端用 **springdoc-openapi** 从 Spring MVC Controller 与 DTO 生成 OpenAPI 文档，输出并提交 `contracts/openapi.yaml`；接口变更在 PR 中通过 diff 评审。
- 前端用 `openapi-typescript` + `openapi-fetch` 从契约生成类型化客户端，请求参数与响应类型由编译器保证。
- DTO 使用 **Jakarta Validation** 注解声明约束，与 springdoc 生成的 OpenAPI 描述同源（文档写的校验与实际校验不分叉）。
- 统一结果与错误：
  - 成功：直接返回业务响应 DTO；创建类资源可用 201。
  - 错误统一 `{ "code": "...", "message": "...", "details": ... }`；401 未认证、403 无权限、404 资源不存在、409 状态冲突/重复操作、422 业务校验失败（如一致率不达标、格式非法）。
  - 分页：`page`、`pageSize`，响应 `{ items, total, page, pageSize }`。
  - 幂等：`requestId` 仅对下列会重复产生业务结果的写操作强制，作为 **JSON 请求体字段**（1–128 字符，不是 header）：006 标注提交 `POST /annotations/{taskId}/{docId}/{stage}/submit`、010 开始裁定 `POST /adjudications/start` 与确认采纳 `POST /adjudications/{id}/confirm`、012 发起导出 `POST /tasks/{taskId}/exports`、015 学生提交 `POST /homework/{id}/submissions`。同一已认证用户、同一操作在 5 分钟内重放同一 `requestId` 只执行一次并返回首次成功结果（并发重放只有一个成功）。注册/登录/退出、创建任务、保存草稿、打回/取消/移交、指南发布、权限位更新和图示上传不要求该字段，依靠状态机、唯一约束、事务或覆盖语义处理重复请求。阶段 0 验收决议见 `plans/2026-12-26-stage0-acceptance.md` D-03。

### 2.6 数据与持久化

**MySQL 8 + MyBatis-Plus + Flyway**。标注数据模型的核心是版本与追溯：

- 实体与规则以设计文档 v1.3 §4.12 为准，主要表：`user`、`guide`、`task`、`task_member`、`document`、`document_stage`、`cutting_version`、`cutting_unit`、`annotation_version`、`annotation_slot`、`element`、`relation`、`adjudication_version`、`source_mapping`、`comment`、`export_record`、`homework`、`submission`。
- **主键与账号（阶段 0 验收决议 D-01）**：所有业务表主键统一为 `id char(26)` ULID，外键同类型。`user.id` 是 ULID；`user.username` 是唯一的登录账号（`varchar(64)`，去除首尾空白后比较），不是主键；`user.display_name` 可空，缺省展示回退到 `username`。`guide`、`homework`、`submission` 等同样使用 ULID，不使用 `BIGINT AUTO_INCREMENT`。HTTP `AuthUser` 返回 `id`（ULID）、`username`、`displayName`、`accountType`、`permissions`；前端账号区展示 `displayName || username`。
- **阶段状态**按任务×文书×阶段记录在 `document_stage(task_id, doc_id, stage, stage_status, stage_locked, ...)`，唯一约束 `(task_id, doc_id, stage)`；同一任务的不同文书独立推进。
- **版本追加、不覆盖**：每次提交产生新版本；`annotation_slot` 记录每人每阶段最新有效版本；裁定版本保存完整快照与来源映射；`adjudication_version` 的草稿保存 `selections_json`、`edits_json`。
- **并发控制**：开始裁定、确认采纳等状态迁移使用条件更新（`UPDATE document_stage ... WHERE stage_status = ...`）结合唯一约束，影响行数校验；冲突返回 409。
- **嵌套关系**以操作数结构表达：操作数可以是要素或已创建关系，持久化到 `relation.operands_json`；关系类型由最外层运算符推导，不单独存字段。
- **Flyway 迁移**：数据库结构变更只能通过 `resources/db/migration/V<版本>__说明.sql` 提交；启动时自动迁移（或由运维显式执行，团队统一）；生产/测试库不开启自动 DDL 生成。
- **MyBatis-Plus**：Mapper/Repository 封装条件查询与批量写入；复杂查询优先写 XML/SQL，避免在 Controller 中拼 SQL；Mapper 返回 PO，应用服务转换为 VO/DTO。
- **文本坐标**统一使用文书全文的字符偏移（`start`/`end`），切割单元与要素区间必须无损还原原文。
- **事务边界**：创建任务、标注提交、开始裁定、确认采纳、打回/取消、导出任务创建等由应用服务 `@Transactional` 控制；领域层不自行开启事务。
- **任务不可删除**：不为任务提供删除接口；任务完成后冻结，任务及其版本、批注、来源映射、导出记录不物理删除。测试数据使用独立测试库清理；若后续需要处置误建任务，另行评审管理员软归档/作废方案（保留数据与操作记录）。
- **文件存储**：上传原文与导出产物保存在可配置的本地目录（环境变量 `APP_STORAGE_ROOT`，默认 `./data`），按任务/文书/导出版本分目录存放；路径记录在数据库，**不通过静态服务器直接暴露**，下载必须经后端鉴权后流式返回。选择本地目录是因为课程项目为单实例部署、无需引入对象存储；若后续需要多实例或大容量，替换为 MinIO/对象存储只需实现同一 `StorageService` 接口。`data/` 不入 Git，随数据库一起备份。
- **图示导出上传（012）**：图片格式（PNG/JPG/SVG）由前端从当前最终裁定版本渲染并导出，先调用 `POST /tasks/{taskId}/exports/diagram-assets` 上传产物，再以返回的 `diagramUploadId` 发起同格式导出；服务端只校验、暂存、打包和记录，不重绘图形。上传资产 30 分钟内有效，仅限同任务、同格式、同参与者使用一次；JPG 由前端把渲染结果转为 JPEG，不改变服务端不重绘的约束。数据格式（XLSX/JSON）由服务端按最终快照生成，不需要上传。阶段 0 验收决议见 `plans/2026-12-26-stage0-acceptance.md` D-04。

### 2.7 工程组织

仓库为单仓多应用：

```
frontend/      Vite + Vue 3 + TypeScript 前端
backend/       Spring Boot（Java 17）服务端
contracts/     openapi.yaml（唯一契约）
requirements/  需求、设计文档与标注指南（本项目文档目录）
prototype/     第一版原型（参考材料，不作为生产代码）
```

其他目录与配置文件约定：

- `.env.example` 提交模板，`.env` 不入库；`node_modules/`、`dist/`、`target/`、`data/` 不入库。
- 数据库迁移脚本、OpenAPI 契约必须入仓；前端 lockfile 入仓。
- 文档/代码如涉及需求变更，先更新需求与设计文档，再同步修改契约与本文件。

### 2.8 本地开发环境

**只把 MySQL 放进 Docker，前端与后端在宿主机原生运行。**

原因：

- **必要性在数据库**：MySQL 是唯一难以保证组内一致的依赖；不同本机安装存在版本差异与 `lower_case_table_names` 等隐蔽差异（Windows 默认 1、Linux 默认 0，表名大小写行为不同）。用 Compose 固定镜像小版本与字符集，从源头消除此类问题。
- **前后端不容器化**：容器内跑 Vite 会牺牲热更新并增加挂载/转发成本；后端在宿主机直接运行便于断点调试和热重启，课程项目收益更高。两者只连接容器暴露的 MySQL 端口。

约定：

- `docker-compose.yml` 提交入仓，镜像**锁定到具体小版本**（如 `mysql:8.0.x`，不使用 `latest`）。
- 数据库端口映射到非默认端口（如 `3307:3306`），避免与组员本机 MySQL 冲突；连接串通过 `.env` 注入。
- 数据使用命名卷持久化，容器重建不丢数据。
- 服务端字符集固定 `utf8mb4`。
- `.env` 不入库，提交 `.env.example` 供复制。

环境要求与启动命令：

- 后端：**JDK 17**、**Maven 3.9+**。在 `backend/` 下执行 `mvn spring-boot:run`；测试 `mvn test`；打包 `mvn clean package`。
- 前端：**Node 20 LTS 或更高**、**pnpm**。在 `frontend/` 下执行 `pnpm install`、`pnpm dev`、`pnpm test`、`pnpm build`。
- 数据库：在仓库根目录执行 `docker compose up -d`；`docker compose down` 停止但保留卷。

建议环境变量（以团队实际 `.env.example` 为准）：

```
DB_HOST=localhost
DB_PORT=3307
DB_NAME=legalarg
DB_USER=legalarg
DB_PASSWORD=change-me
JWT_SECRET=change-me-to-a-long-random-string
APP_STORAGE_ROOT=./data
SERVER_PORT=8080
VITE_API_BASE_URL=http://localhost:8080/api
```

### 2.9 测试与代码质量

- **后端**：JUnit 5 + Mockito + MockMvc。领域层（标签、关系表达式、一致率、差异对齐、拼装、状态机）使用纯单元测试；应用服务用 Mockito Mock Repository 编写类间协作测试，重点覆盖提交、重复提交、80% 门槛、拼装与来源映射、打回与批注、权限；Controller 用 MockMvc 测 HTTP 映射与校验。
- 权限相关至少覆盖：普通用户全量任务接口被拒、"我的任务"只含本人参与任务；管理员任务管理只返回元数据且无结果导出权；非参与者/未完成任务/管理员内容导出均被拒；不存在任务删除接口。
- **前端**：Vitest + Vue Test Utils 覆盖领域规则镜像、组件与关键交互；类型检查纳入构建流程。
- **共享测试向量**：同一组 JSON 测试用例（标签校验、关系元数/方向、嵌套表达式规范化、切割一致率边界、拼装预期）放在仓库共享目录（如 `testdata/`），由 JUnit 与 Vitest 共同读取，防止前后端规则漂移。
- **代码质量**：前端 ESLint + Prettier；后端遵循 Spring Boot/Maven 项目约定，保持包结构与依赖规则；提交前运行 `mvn test` 与 `pnpm test`。

### 2.10 版本控制与协作

- Git 仓库，`main` 为主干，特性分支开发，通过 PR 合入；合并前至少完成构建、测试与契约 diff 检查。
- 契约 `contracts/openapi.yaml`、Flyway 迁移脚本、`.env.example` 入仓；`.env`、`data/`、`node_modules/`、`dist/`、`target/` 不入仓。
- 需求变更先改需求文档，再改设计文档与架构文档，最后落到契约与实现。

### 2.11 二期扩展预留

- **AI 辅助标注**：本期不实现。领域层预留 `AiAssistantPort` 端口；二期在标注/裁定工作台提供 AI 对话面板，AI 可读取当前任务上下文并写入标注，但**不能提交**，学生作业不可用；AI 服务接入方式与数据外发边界在二期确认。实现时走管道-过滤器：上下文装配 → 模型适配 → 结果校验（复用领域校验）→ 写回，并记录操作来源 `human | ai`。
- **批量创建任务与标注工作组**：本期不实现。二期增加 `workgroup` / `workgroup_member` 聚合，按「文书 × 工作组」复用任务创建服务生成任务；同一工作组不得重复分配同一文书。
- 其余二期项（导出再导入、图上建关系、复杂教学统计等）见需求 v1.1 §5.12 与 §8.4。

---

## 三、文档关系

| 文档 | 作用 | 优先级 |
| --- | --- | --- |
| `requirements/` 下的需求文档 v1.1 与指南 v1.2 | 功能范围、业务规则、标注体系 | 功能以需求为准；标注体系以指南为准 |
| 《LegalArg-Annotator 设计文档 v1.3》 | 体系结构视图、详细设计、接口签名与数据设计 | 设计/接口细节以设计文档为准 |
| 本文件 `architecture.md` | 技术选型、工程结构、模块边界、开发运行约定 | 技术指导；与设计文档冲突时以设计文档为准并同步修订本文件 |

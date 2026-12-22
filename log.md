# 开发日志

> 本文件是所有成员的共同开发日志。**只追加，不改写或删除他人记录**。
> 规则见根目录 [`CLAUDE.md`](./CLAUDE.md) 第 6 节。
>
> 每完成一段有意义的开发工作（功能、缺陷修复、契约/迁移、重要文档或规范变更），在本文件末尾追加一条记录。
> `填写人` 必须写明成员（姓名或组内代号）与 Agent 名称/工具，例如 `A / Claude Code`；不得只写“AI”或留空。

## 填写格式

```text
## YYYY-MM-DD HH:mm — [Spec 编号] 简短标题

- 填写人：<成员姓名或组内代号> / <Agent 名称>
- 分支 / 提交：<分支名> / <commit hash 或 PR 链接>
- 关联 Spec / AC：specs/<路径> / AC-xx、AC-yy
- 完成内容：...
- 验证：<实际运行的命令与结果；人工验收步骤与结果>
- 遗留 / 下一步：...
```

> 提示：将本段格式说明保留在前部作为填写参考；实际记录请追加在文件末尾，按时间顺序排列，不要覆盖已有记录。

## 2026-12-22 13:34 — [初始化] 前后端工程、契约与 OpenDesign UI 基线

- 填写人：A / DeepSeek Harness
- 分支 / 提交：main / 首次提交（chore(repo): 初始化项目工程、设计基线与开发文档）
- 关联 Spec / AC：无（阶段 0 工程初始化；计划见 plans/2026-12-22-project-initialization.md）
- 完成内容：建立 Spring Boot 3.3.5 / Java 17 后端骨架（health、统一错误体基础、Spring Security/CORS、MyBatis-Plus/Flyway/MySQL 依赖、V1__baseline.sql）；建立 Vite + Vue 3 + TypeScript 前端骨架（Pinia、Router、Element Plus、OpenAPI 生成类型、健康检查初始页）；新增 compose.yaml、.env.example、contracts/openapi.yaml、README 与 .gitignore 更新；通过 OpenDesign MCP（frontend-design、Notion 方向）生成并归档「墨蓝案卷 · 朱批细线」UI 基线到 design/ui-baseline/；补充开发规范 bootstrap 例外及本计划/日志。
- 验证：后端 `mvn -Dtest=HealthControllerTest test` 通过（先确认缺实现时测试编译失败，再实现后通过），`mvn -DskipTests package` 成功；前端 `pnpm run test` 2 passed，`pnpm run build` 成功（Element Plus 全量引入导致大 chunk 警告）；`docker compose config -q` 通过；OpenDesign 运行成功（artifact 语法校验通过），默认「我的任务」在 Edge 无头 1440px 截图检查；前端初始页在 1440/1280 截图检查。验证环境 JDK 25（release 17）、Node 24.18、pnpm 11.28。
- 遗留 / 下一步：Docker daemon 未运行，未启动 MySQL、未做完整 Spring 上下文/全栈联调；未安装 JDK 17，依赖已通过 `pnpm install --ignore-scripts`（沙箱环境无法执行 esbuild/vue-demi 的 postinstall）；全量引入 Element Plus 的 chunk 提醒后续优化；OpenDesign 原型的其他视图尚未逐页截图，原型不连后端、仅为设计参考。下一步按 Specs 001–003 与 004–007 开第一批迭代。

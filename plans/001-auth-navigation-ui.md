# 001 账号注册登录与导航 UI 交付计划

- 日期：2026-12-25
- 关联 Spec：[specs/platform/001-account-auth-and-navigation.md](../specs/platform/001-account-auth-and-navigation.md)
- 负责人 / Agent：A / DeepSeek Harness
- 范围：阶段 0 / 阶段 1 中 A 负责的第一批 UI（Spec 001 的前端模板 + mock 可运行演示）
- 状态：本轮交付完成，待 PR 评审

## 目标

按 Spec 001 交付第一版可运行的 Vue 账号与导航 UI：

- 登录、注册表单（加载、成功、失败、字段错误）；
- 登录后的应用外壳：按账号类型/权限位计算顶部导航、默认入口、账号区与退出登录；
- 路由守卫：未登录跳登录；越权访问回到有权限页面并显示提示；
- 登录凭据仅保存在内存，不写 localStorage；
- 用 mock 认证适配器支持本地演示，真实后端接口与鉴权由 C 按后续联调接入（本次不实现后端业务）。

## 说明

- Spec 001 当前状态仍为“草案”；本计划先按草案交付 UI 模板，**不宣称 001 已验收**，待团队评审并与后端契约对齐后更新。
- 使用 OpenDesign MCP 生成 Spec 001 专用设计稿（`legalarg-001-auth-ui`），与已归档的「墨蓝案卷 · 朱批细线」视觉方向一致；设计稿是参考，规则以 Spec 001 为准。
- 契约先行：补充 `contracts/openapi.yaml` 中的 auth 操作草案并重新生成前端类型；若后端负责人调整字段，以更新后的契约重新生成。
- 后端未实现前使用前端 mock 适配器（`VITE_AUTH_ADAPTER=mock` 默认，真实适配器预留）；不得把 mock 冒充真实认证。

## 步骤

- [x] 分析 Spec 001 的 AC 与状态/导航矩阵
- [x] 补充 auth 契约草案（register/login/logout）并生成 `schema.d.ts`
- [x] 先写组件/路由守卫测试（红）：表单状态、角色导航、默认路由、越权回退、退出后清空
- [x] 实现 session store、auth mock/真实适配器、登录/注册视图、应用壳与占位页、路由守卫（绿）
- [x] 获取 OpenDesign Spec 001 设计稿，归档 `design/001-auth-navigation/` 并校对与实现一致
- [x] 更新样式与可访问性；在 1440/1280 实际截图检查
- [x] 运行 `pnpm test`、`pnpm build`；更新日志（仅记录 UI 模板验证，不冒充后端验收）
- [x] 提交并推送分支，发起 PR 评审

## 验证计划

- `frontend` Vitest：登录/注册成功、加载禁用、错误提示；普通/教师/学生/专家/管理员导航；默认路由；未登录/越权路由守卫；退出清空内存与本地存储为空。
- `pnpm build` 类型检查与构建。
- 浏览器本地截图：登录页、注册页、登录后普通用户壳（可含管理员壳）。
- 后端 auth 未实现，不做真实 API / 数据库 E2E；文档如实列为待联调。

## 风险与依赖

- 后端 auth 契约最终字段由 A 与 C 对齐；本分支先提供草案，mock 适配器隔离实现。
- OpenDesign 生成耗时不确定，生成期间先做契约、测试与代码。
- 不实现真实认证/密码存储（C 的后端职责），不将 mock 数据写入生产。

## 结果

- 交付：登录/注册视图、按账号类型/权限位计算的顶部导航、账号区/退出菜单、默认入口与路由守卫；所有导航目标为占位页（内容属于后续 Spec）。
- 认证边界：默认前端 mock（`VITE_AUTH_ADAPTER !== 'api'`），不写 localStorage/sessionStorage；真实适配器已按 `contracts/openapi.yaml` 的 auth 操作编写，待 C 的后端与真正的 JWT 联调；**Spec 001 仍为草案，未验收**。
- TDD：先写 `access.spec.ts`、`session.spec.ts` 并确认因模块未实现而失败，再完成实现；组件/守卫测试随后覆盖。最终 `pnpm test`：5 个测试文件、28 条通过；`pnpm build` exit 0（类型检查通过）。
- 设计：OpenDesign Spec 001 参考稿归档于 `design/001-auth-navigation/`；设计稿有演示条、默认展开菜单与其自定的演示路径，未照搬；正式实现按 Spec 路由与规则。
- 视觉检查：Vue 登录页 1440/1280 截图、登录后教师身份壳 1440 截图；OpenDesign 登录参考稿 1440 截图。未对所有角色/所有错误状态逐页截图，已由组件测试覆盖主要行为。
- 已知待办：C 实现后端认证并与 A 对齐契约字段；前端真实适配器联调；现有 `VITE_AUTH_ADAPTER=api` 的端到端验证尚未执行。
- 备注：移除了上一轮工程初始化首页 `HomeView.vue` 及其旧测试（属于脚手架占位页，已被正式 `/login` 替代）；首页改由账号入口驱动。

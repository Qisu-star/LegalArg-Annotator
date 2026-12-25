# Spec 001 · 账号注册登录与导航 UI 设计参考

本目录保存 OpenDesign MCP 为 **Spec 001「账号注册登录与登录后导航」** 生成的独立高保真参考稿。

- 生成日期：2026-12-25
- 设计系统 / 视觉方向：Notion 暖中性 →「墨蓝案卷 · 朱批细线」
- 入口：[`index.html`](./index.html)（原生 HTML/CSS/JS，可离线直接打开）
- 来源：OpenDesign 项目 `legalarg-001-auth-ui`（`frontend-design`）

## 设计范围

只围绕 Spec 001：

- 登录页、注册页及加载 / 字段错误 / 凭据错误 / 用户名占用等状态；
- 登录后顶部导航与账号区：普通用户、教师、学生、专家、管理员五种身份；
- 我的任务、任务管理、指南列表、作业列表、用户管理的标题与占位内容（正式页面内容不在 001 范围）；
- 路由守卫的越权提示与回退；
- 底部可收起的「原型演示」控制条：切换预览身份、查看表单状态、尝试访问路由。

## 可复用与不直接采用

**可复用**：深墨蓝 + 暖白纸面 + 朱砂小印章的视觉语言；左右分栏登录版式；表单、标签、账号下拉菜单、权限导航高亮和错误/加载状态的样式与信息层级。

**设计稿中的原型演示控件不进入正式界面**：底部「原型演示」条、默认展开账号菜单、演示账号快捷填入、演示用状态切换和其 `demo_*` / `demo1234` 凭据，都只是审阅原型的手段。

**正式实现不保留设计稿中的印章 logo、流程步骤介绍与页面上的 Spec 标注**：评审时确认登录等正式入口只保留平台名与必要说明，不展示「法」字方印、切割/要素/裁定步骤或 `Spec 001` 字样；正式实现已按此调整。

**路径以正式 Spec / 前端路由为准**：设计稿用 `/assignments`、`/admin/tasks`、`/admin/users` 等演示路径；正式前端使用 `/my-tasks`、`/tasks`、`/guides`、`/homework`、`/users`。设计稿不修改 Spec 001，也不代表已经接入真实认证。

## 对应交付

- 正式实现：[`frontend/src/views/AuthView.vue`](../../frontend/src/views/AuthView.vue)、[`frontend/src/components/AppShell.vue`](../../frontend/src/components/AppShell.vue)、[`frontend/src/router/index.ts`](../../frontend/src/router/index.ts)
- 交付计划：[`plans/001-auth-navigation-ui.md`](../../plans/001-auth-navigation-ui.md)
- 该设计稿由 OpenDesign 内层 Agent 生成，已做交付物语法校验；归档时仅核对登录页 1440px 截图，其余视图未逐页截图。

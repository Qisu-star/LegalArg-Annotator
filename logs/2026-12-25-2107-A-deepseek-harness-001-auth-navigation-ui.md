# 2026-12-25 21:07 — [001] 账号注册登录与导航 UI 模板交付

- 填写人：A / DeepSeek Harness
- 分支 / 提交：feat/001-auth-navigation-ui / 本次提交（feat(ui): 交付 Spec 001 账号与导航 UI 模板）
- 关联 Spec / AC：specs/platform/001-account-auth-and-navigation.md / AC-01–AC-10（仅前端 UI 模板与 mock 认证；后端认证未实现，不宣称 001 已验收）
- 完成内容：按 Spec 001 交付首批 Vue UI：登录、注册（加载/错误/字段关联/重复用户名）、按账号类型与权限位计算的顶部导航、账号区与退出登录、默认入口、未登录/越权路由守卫与提示；登录凭据只存于 Pinia 内存；补充 auth 契约草案（register/login/logout）与生成的 OpenAPI 类型；增加 mock 认证适配器与真实 API 适配器；通过 OpenDesign MCP 生成并归档 `design/001-auth-navigation/` 设计参考；移除旧的初始化占位首页。
- 验证：先写 `access.spec.ts` / `session.spec.ts` 并确认缺少实现时失败（红），再完成实现；最终 `pnpm run test` 5 个测试文件 28 条通过；`pnpm run build` exit 0（vue-tsc 通过）；Edge 无头截图检查登录页 1440/1280 与教师身份登录后外壳 1440；OpenDesign 参考稿登录页 1440 截图检查、交付物语法校验通过。
- 遗留 / 下一步：C 实现后端认证/密码存储/JWT 后，与 A 对齐 auth 契约字段，并设置 `VITE_AUTH_ADAPTER=api` 做真实联调与 001 验收；Spec 001 仍为草案；未对其他角色/全部错误状态逐页截图（主要行为由组件测试覆盖）；前端 auth 契约字段在实现时以双方确认版本为准。原 `HomeView.vue` 及测试已由正式 `/login` 入口替代。

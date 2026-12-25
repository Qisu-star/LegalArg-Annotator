# 2026-12-25 21:16 — [001] 去除登录页原型标注与印章 logo

- 填写人：A / DeepSeek Harness
- 分支 / 提交：feat/001-auth-navigation-ui / 本次提交（fix(ui): 移除登录入口原型标注与印章 logo）
- 关联 Spec / AC：specs/platform/001-account-auth-and-navigation.md（前端 UI 评审调整，不改变 AC 范围）
- 完成内容：按评审意见清理正式登录/注册入口——去掉「法」字方印及背景水印，只保留平台名与副标题；去掉左下角 `Spec 001` 标注和「切割 / 要素·标签 / 裁定」流程步骤；简化表单引导文案；同步 `design/001-auth-navigation/README.md` 的说明；新增回归测试，防止登录/注册入口再次出现原型标注、流程步骤或印章。
- 验证：`pnpm run test` 5 个测试文件、29 条通过（新增 1 条回归测试）；`pnpm run build` exit 0；清理后重新截取 1440px 登录页检查（仅平台名、无 Spec/流程/印章）。
- 遗留 / 下一步：mock 演示账号面板仍仅在 mock 模式下显示，接入真实认证后应隐藏/移除；其余 001 后端联调等待 C。

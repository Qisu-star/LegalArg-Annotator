# 2027-01-02 21:07 — 修复 `.env.example` 管理员显示名导致重建库乱码

- 填写人：A / DeepSeek Harness
- 分支 / 提交：`fix/env-example-admin-display-name`（基于 `main` `4add7a1`）/ `1132fa5`；PR #28：<https://github.com/Qisu-star/LegalArg-Annotator/pull/28>
- 关联 Spec / AC：无对应 Spec（本地环境配置缺陷修复，影响 001 首次启动创建管理员的显示名）
- 完成内容：
  - `.env.example` 的 `ADMIN_DISPLAY_NAME=平台管理员` 改为 Unicode 转义 `ADMIN_DISPLAY_NAME=\u5E73\u53F0\u7BA1\u7406\u5458`，并加一行注释说明非 ASCII 显示名必须转义。
  - 原因：后端通过 `application.yml` 的 `spring.config.import: optional:file:./.env[.properties],optional:file:../.env[.properties]` 读取根 `.env`，Spring 的 `OriginTrackedPropertiesLoader` 按 ISO-8859-1 解析并支持 `\uXXXX`；直接写 UTF-8 中文会被错误解码（双重编码）后写入数据库，导致用户管理页显示 `å¹³å°ç®¡çå`。
  - 当前运行库中的 `admin.display_name` 已在本轮之前手动修复为“平台管理员”；本提交只防止**重建库或新环境从 `.env.example` 复制配置**时再次出现乱码。
  - 未修改后端、前端业务代码、契约、迁移或已有 `.env`（ignored）。
- 验证：
  - 使用 Spring Boot 3.3.5 的 `PropertiesPropertySourceLoader` 分别加载 `.env.example` 与 `.env`，`ADMIN_DISPLAY_NAME` 解码结果码点均为 `U+5E73 U+53F0 U+7BA1 U+7406 U+5458`（“平台管理员”）。
  - `git diff` 仅涉及 `.env.example` 与本日志，无密钥/临时文件。
- 遗留 / 下一步：
  - 待评审合并 PR #28。
  - 若希望以后允许在 `.env` 中直接写 UTF-8 中文，需要调整后端加载方式（例如统一约定环境变量注入或自定义编码转换），属于后续改进，本次不做。
  - 用户管理界面是否展示用户 UID 为产品/UI 决策，本分支不改。

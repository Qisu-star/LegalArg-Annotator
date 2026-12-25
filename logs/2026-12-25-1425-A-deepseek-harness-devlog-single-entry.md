# 2026-12-25 14:25 — [规范] 开发日志改为 logs/ 单条目文件

- 填写人：A / DeepSeek Harness
- 分支 / 提交：docs/devlog-single-entry-files / 本次提交（docs(workflow): 将开发日志改为单条目文件）
- 关联 Spec / AC：无（团队开发规范；修改 CLAUDE.md 第 6 节、根 log.md、README）
- 完成内容：根目录 `log.md` 改为说明与索引，不再承载具体记录；实际开发日志落到 `logs/`，每个完成单元一个独立文件，文件名为 `YYYY-MM-DD-HHMM-<成员代号>-<agent>-<slug>.md`；把 2026-12-22 的初始化日志完整迁移到 `logs/2026-12-22-1334-A-deepseek-harness-project-initialization.md`；更新 CLAUDE.md 第 6 节、协作提示和提交前检查清单，以及 README 中的日志入口。
- 验证：文档与规则变更，已检查所有日志入口；旧日志内容完整迁移、未删改事实；无需运行代码测试。
- 遗留 / 下一步：后续日志按新规则新增到 `logs/`，不再编辑根 `log.md` 追加记录；本分支按 PR 流程评审。

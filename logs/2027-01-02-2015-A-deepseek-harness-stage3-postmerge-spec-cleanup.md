# 2027-01-02 20:15 — [阶段 3 合并后复核] 清理 012 Spec 冲突合并遗留与过时文档表述

- 填写人：A / DeepSeek Harness
- 分支 / 提交：`docs/stage3-post-merge-spec-cleanup`（基于 `main` `68d106b`）/ `4986218`；PR #25：<https://github.com/Qisu-star/LegalArg-Annotator/pull/25>
- 关联 Spec / AC：012（结果查看与导出）、`specs/README.md`、根 `README.md`；复核 PR #23（B）与 PR #24（A）合并结果
- 完成内容：
  - 复核合并结果：PR #24 已合并为 `68d106b`（冲突解决提交 `bff9ebc` 合并了 `main` `d69284a`，即 B 的 PR #23）。合并后的 `main` 上代码门禁全部通过：后端 `mvn test` **220 tests，0 failures，0 errors**；前端 `pnpm test` **33 files / 272 tests 通过**；`pnpm typecheck`、`pnpm build` 通过；无冲突标记残留；B 的 `ExportService` 独立事务清理修复仍在。
  - 发现并修复合并遗留文档问题（仅文档，不改代码/契约/迁移）：
    1. `specs/export/012-result-view-and-export.md`：合并后出现**重复的 AC-06 行**（B 的旧行 + A 的新行）；已合并为单行，同时保留 B 的“多 PNG 导出 ZIP 真 HTTP 含 2 条目”与 A 的自动渲染 SVG/PNG/JPG/XLSX/JSON 下载校验证据，删除过时“待 A 的 013 最终验收”。
    2. 同一文件：验收记录丢失 B PR #23 的追加事实且遗留过时限制；已补回 B 的“格式与过期清理 26 项断言 / 跨任务与失败恢复 15 项断言”、CSV 未单独真实 HTTP 复测限制，并更新 A 真实链路/门禁记录为合并后复跑证据（门禁口径不变：后端 220 tests、前端 33 files / 272 tests）。
    3. `specs/README.md`：B、C 历史段落中“A 尚未合入/Spec 仍为草案/待评审”等旧句改为历史表述并指向最终状态；0.9.0 字段说明校正为 `AdjudicationPending` 的 `document`、`elements` 与 `AdjudicationDetail` 的 `document`、`experts`。
    4. 根 `README.md` 顶部仍写“阶段 3 的 008–011 工作台与 013 图示 UI 仍待 A 合入”，已更新为 A 侧工作台/图示/自动导出已交付、Spec 001–016 已验收（017 仍草案）。
  - 合并后真实链路复跑（`main` `68d106b` 代码；独立临时 MySQL 8.0.46 3307 + 后端 8080 + API 模式前端 5173 + 无头 Edge，Flyway V1–V9）：`.spike/stage3a-fixture.mjs` 新建夹具（新任务 `01MBB53RMX6C30AQZ6T307SR9Q`）→ `.spike/cdp-stage3a-e2e.mjs` 全链路通过（切割裁定→要素标注/打回批注/重提/取消/移交专家/专家确认→关系工作台与图示→关系裁定→任务完成→结果页图示与导出），`STAGE3A-E2E-OK`；`.spike/cdp-stage3a-export-extra.mjs` 通过，JPG 3,716B（`ffd8ff…`）、XLSX 7,111B（Office ZIP）、JSON 4,148B 下载校验成功，`STAGE3A-EXPORT-EXTRA-OK`；SVG 5,177B、PNG 11,775B（PNG 签名）通过；日志 `.spike/postmerge-e2e.log`、`.spike/postmerge-export-extra.log`（ignored）。
- 验证：
  - 合并后 `main`（`68d106b`）门禁：后端 220 tests / 0 failures / 0 errors；前端 33 files / 272 tests；`vue-tsc --noEmit` exit 0；`pnpm build` exit 0。
  - 合并后真实链路与五种导出格式下载复跑通过（见上）；临时 MySQL/后端/preview/Edge 已停止并清理数据目录与 profile；截图/日志保留在 ignored `.spike`。
  - 文档一致性检查：无重复 AC 行、无冲突标记、`specs/README.md`/`README.md`/012 无“待 A/尚未合入/仍为草案（除 017 与历史叙述）”等过时表述。
- 遗留 / 下一步：
  - 本分支仅文档清理；PR #25 待团队评审/合并（不改 `main` 直推）；此前 012 中记录的限制（CSV 未单独真 HTTP、A 未在真实浏览器复测失败/过期/跨任务上传、完整键盘/读屏人工走查等）仍然有效。
  - B 的 PR #23 已合并且其导出清理/格式验证真实 HTTP 证据已并入 012 验收记录；当前除本清理 PR #25 外无其他开放 PR。

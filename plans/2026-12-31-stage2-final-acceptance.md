# 阶段 2（M2）最终验收：合并后修复与验收结论

- 日期：2026-12-31
- 负责人：A / DeepSeek Harness
- 分支：`fix/stage2-main-loader-cleanup`（基于 PR #17 合并后的 `main` `6805822`）
- 关联：阶段 2 出口（004–007 验收、最小闭环、Spec 索引更新、M2 通过）；PR #16、PR #17；Spec 004 BR-05/AC-03、005 AC-05、001–007 验收状态。

## 1. PR #17 合并后的门禁检查

- PR #17 已合并为 `main` `6805822`；合并时冲突文件采用 main 版本（`CurrentUserLoader.loadById -> Optional`、`JwtAuthenticationFilter` 等）。
- 但 PR 分支新增的 `UserCurrentUserLoader.java` 及其测试没有被删除，合并后仍留在 `main`；该类实现的是旧接口 `load(...)`，与 main 的 `CurrentUserLoader.loadById` 不兼容，`mvn test` 在编译阶段直接失败（`UserCurrentUserLoader` 未实现 `loadById`）。同时 main 原 `DatabaseCurrentUserLoader` 也在，即使强改签名也会出现两个 `CurrentUserLoader` bean 冲突。
- 修复：从 `main` 建立本分支，删除 `UserCurrentUserLoader.java` 与 `UserCurrentUserLoaderTest.java`，完整保留 main 的 `CurrentUserLoader`、`DatabaseCurrentUserLoader`、`JwtAuthenticationFilter` 及测试。
- 保留 C 的有效增量：`GlobalExceptionHandler` 的 405 处理与 `GuideControllerTest`、`AuthController/AuthService` 的退出当前用户与日志、`AuthControllerTest` 退出用例、`GuideManagementView.spec`/`UserManagementView.spec` 新增的加载/空/失败/保存失败测试。

## 2. 阶段 2 验收待办落实：裁判理由提取排除后接逗号

- 依据用户确认及《中文裁判文书说理部分法律论证结构标注与图示指南（v1.2）》，普通文书提取裁判理由时排除“本院认为”后紧接的逗号。
- 修改：`ReasoningRangeExtractor` 新增前缀跳过逻辑（空白 → 全角/半角逗号 → 空白）；Spec 004 BR-05/AC-03 同步明确；更新 `ReasoningRangeExtractorTest`（新增半角逗号+空白用例）、`DocumentServiceTest`、`DocumentControllerTest`。
- 最终真实最小闭环：合成文书提取范围由 `15 – 105` 修正为 `16 – 105`，提取文本从“当事人一方…”开始，不再有前导逗号；任务创建及后续切割提交均成功。

## 3. 验证结果

- 后端 `mvn test`（JDK 25，`-DargLine="-Djdk.attach.allowAttachSelf=true -Dnet.bytebuddy.experimental=true"`）：**130 tests，0 failures，0 errors**。
- 前端 `pnpm test`：**13 test files / 73 tests 通过**；`pnpm build`（默认 mock 模式）：**exit 0**。
- 真实环境（`.spike` 独立临时 MySQL 8.0.46 3307 + final backend 8080 + API 模式前端 5173 + 无头 Edge）：
  - 最终最小闭环（修复后）：登录 → 五步向导创建任务（提取范围 `16 – 105`）→ 我的任务 → 切割工作台（3 个一级预切单元、无损 100%）→ 合并 2 单元 → 提交成功；服务端当前有效版本 2 单元、阶段仍为 `annotating`；日志 `MINIMAL-LOOP-OK`。
  - 待裁定入口（PR #16 修复在最终 main 上复测）：双标注员提交后 `pending_adjudication`，裁定者 API 返回 `adjudicate enabled=true/stage=cutting/docId` 正确；真实点击仍停留 `/my-tasks` 并显示“暂未开放：对应工作台将在后续阶段提供”；日志 `ADJUDICATE-FEEDBACK-OK`。
  - 接口回归：认证用户 `PUT/DELETE /guides/{id}` 返回 `405 METHOD_NOT_ALLOWED`，`POST /auth/logout` 返回 204；日志 `HTTP-405-LOGOUT-OK`。
  - 早前 A 侧 006/007 工作台 1440/1280、合并/拆分/撤销重做、草稿恢复、重复提交/待裁定等链路证据仍适用；本次最终代码再次覆盖最小闭环。

## 4. 验收结论与状态

- **阶段 2 / M2 A 侧验收检查通过**：004–007 的 A 侧 UI 与前后端联调证据齐备，最小闭环可在真实 MySQL/后端/API 模式前端/无头 Edge 上演示；门禁全部通过。
- **Spec 状态更新为已验收（2026-12-31）**：001（A 接受 C 的 PR #17 真实环境证据并确认）、002/003（C 已验收）、004–007（A 阶段 2 最终验收确认）；`specs/README.md` 索引已同步。
- 已知限制（不阻塞 M2，转入后续）：004/005 多文书 UI 与逐文书阶段列表/切换未实现；010/011 未实现，真实“裁定中”锁定、打回重开与裁定路由未验证（当前待裁定入口显示暂未开放提示）；真实浏览器断网本地兜底故障注入未做；完整键盘/读屏人工走查未独立完成；008–017 属后续阶段（其中 008/009/013 的 UI 设计整理尚未开始）。
- 过程备注：PR #17 在 A 提出 Changes Requested 后仍被合并，且合并后 `main` 编译失败；本分支的清理修复是阶段 2 验收必需项，建议尽快合并热修复，避免后续分支基于不可编译的 `main`。

## 5. 遗留 / 下一步

- 合并本热修复 PR，并在合并后确认 `main` 的后端/前端门禁仍为 130 tests / 73 tests；后续分支从最新 `main` 开始。
- 阶段 3 启动前完成 008/009/013 的 UI 设计整理与契约对齐；010/011 完成后重新联调裁定/打回/锁定与对应入口。
- 将 004/005 多文书 UI、逐文书列表、旧草稿后端清理等列为后续任务，由团队排期。

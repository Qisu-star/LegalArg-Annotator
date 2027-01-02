# 共享标注规则测试向量

`testdata/annotation/shared-rules.json` 是 008/009/010 与 014/015 共用标注口径的跨语言测试向量，来源为 C 在 `backend/src/main/java/com/legalarg/annotator/common/annotation` 落地的共享规则；B 的 008/009/010 与 C 的教学判分应同时消费本文件，避免各自复制一套期望值。

## 消费方

- 后端：`backend/src/test/java/com/legalarg/annotator/common/annotation/SharedAnnotationRuleVectorsTest.java`
  - 指南允许标签与子类型：`AnnotationTagCatalog`
  - 完整标签提交：`ElementValidator`
  - 关系元数、引用完整性、嵌套与规范化：`AnnotationRelationRules`
  - 切割边界 F1：`AdjudicationRules.cuttingPairScore`
  - 来源映射：`AdjudicationAssembler`
- 前端：`frontend/src/domain/sharedAnnotationRules.spec.ts`
  - 子类型目录：`SUB_TYPES`
  - 关系原序/规范化表达式：`buildRelationExpressions` / `buildNormalizedRelationExpressions`

## 分区

| 分区 | 说明 |
| --- | --- |
| `tagAllowedCases` | 指南标签声明与一级标签是否允许；无法识别指南标签时回退全量目录 |
| `subTypeCases` | GM/SM 子类型目录的合法与非法组合 |
| `labelCases` | 提交时的完整标签组合（含 GM/SM 必填子类型与指南限制） |
| `relationCases` | S/A/M/J/I 元数、重复操作数、悬空/后向/自引用、嵌套与规范化；`valid=false` 的用例由后端规则拒绝 |
| `cuttingF1Cases` | 包含裁判理由起止点的边界集合 F1；恰好 `0.80` 不计为通过阈值 |
| `sourceMappingCases` | 切割拼装的 inherited / version / adjudicator 三类来源与 adopted 版本 |

## 维护约定

- 新增规则向量时先更新本 JSON，再让后端与前端测试同时通过；两边不得各存一份期望值。
- 本文件只承载纯规则样本，不包含任务、用户或数据库状态；真实 MySQL/HTTP 链路证据记录在 B 的阶段 3 日志中。

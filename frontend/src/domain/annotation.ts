/**
 * 008–011 标注/裁定工作台共用的前端领域辅助：标签目录、要素标签校验、
 * 关系表达式与引用规则、级联删除与关系标识生成。
 *
 * 服务端仍是最终校验权威；这里只做浏览器侧校验与可读提示，口径与
 * `common/annotation`（共享规则向量 testdata/annotation/shared-rules.json）一致。
 */
import type { components } from '@/api/schema'
import {
  NON_PROPOSITION_TAGS,
  PROPOSITION_TAGS,
  RELATION_RULES,
  RELATION_TYPES,
  SUB_TYPES,
  buildNormalizedRelationExpressions,
  buildRelationExpressions,
  relationTypeName,
  subTypeName,
  tagName,
  type RelationKind,
  type TeachingElement,
  type TeachingRelation,
} from './teaching'

type Schemas = components['schemas']

export type PrimaryTag = Schemas['AnnotationPrimaryTag']
export type SubType = Schemas['AnnotationSubType']
export type StageElement = Schemas['StageElement']
export type ElementAssignment = Schemas['ElementAssignment']
export type ElementAssignmentInput = Schemas['ElementAssignmentInput']
export type RelationOperand = Schemas['RelationOperand']
export type AnnotationRelation = Schemas['AnnotationRelation']
export type StageCuttingUnit = Schemas['StageCuttingUnit']
export type AnnotationStageStatus = Schemas['AnnotationStageStatus']

export {
  NON_PROPOSITION_TAGS,
  PROPOSITION_TAGS,
  RELATION_RULES,
  RELATION_TYPES,
  relationTypeName,
  subTypeName,
  tagName,
  type RelationKind,
}

export interface ElementIssue {
  key: string
  seq: number
  message: string
}

const PRIMARY_CODES: string[] = [...NON_PROPOSITION_TAGS, ...PROPOSITION_TAGS].map((tag) => tag.code)

export function isPrimaryTag(value: string | null | undefined): value is PrimaryTag {
  return typeof value === 'string' && PRIMARY_CODES.includes(value)
}

/** 一级标签允许的二级子类型；非 GM/SM 返回空数组。 */
export function allowedSubTypes(primaryTag: string | null | undefined): string[] {
  if (!primaryTag) return []
  return (SUB_TYPES[primaryTag] ?? []).map((tag) => tag.code)
}

export function requiresSubType(primaryTag: string | null | undefined): boolean {
  return allowedSubTypes(primaryTag).length > 0
}

/**
 * 修改一级标签后的组合归一：不再适用的二级标签被清空（008 BR-06）。
 * 仅用于选择交互；持久化前仍由校验函数拒绝非法组合。
 */
export function labelsForSelection(
  primaryTag: string | null | undefined,
  subType: string | null | undefined,
): { primaryTag: PrimaryTag | null; subType: SubType | null } {
  if (!primaryTag || !isPrimaryTag(primaryTag)) return { primaryTag: null, subType: null }
  const allowed = allowedSubTypes(primaryTag)
  if (!allowed.length) return { primaryTag, subType: null }
  if (!subType || !allowed.includes(subType)) return { primaryTag, subType: null }
  return { primaryTag, subType: subType as SubType }
}

export function elementTagLabel(
  primaryTag: string | null | undefined,
  subType: string | null | undefined,
): string {
  if (!primaryTag) return '待分配'
  const primary = `${primaryTag} ${tagName(primaryTag)}`
  const allowed = allowedSubTypes(primaryTag)
  if (!allowed.length) return primary
  if (!subType) return `${primary}（缺少子类型）`
  return `${primary} / ${subType} ${subTypeName(subType)}`
}

export function isElementAssigned(assignment: Pick<ElementAssignmentInput, 'primaryTag'>): boolean {
  return Boolean(assignment.primaryTag)
}

export function isElementComplete(assignment: Pick<ElementAssignmentInput, 'primaryTag' | 'subType'>): boolean {
  const primary = assignment.primaryTag
  if (!primary || !isPrimaryTag(primary)) return false
  return !requiresSubType(primary) || Boolean(assignment.subType)
}

export function sortElementsBySeq<T extends { seq: number }>(elements: ReadonlyArray<T>): T[] {
  return [...elements].sort((left, right) => left.seq - right.seq)
}

/**
 * 校验要素标签分配。draft 允许待分配或 GM/SM 缺少子类型；submit 要求完整。
 * 返回的 issue 按元素顺序排列，message 以 P{seq} 定位（008 BR-04/BR-07）。
 */
export function validateElementAssignments(
  assignments: ReadonlyArray<ElementAssignmentInput>,
  elements: ReadonlyArray<Pick<StageElement, 'key' | 'seq'>>,
  mode: 'draft' | 'submit',
): ElementIssue[] {
  const issues: ElementIssue[] = []
  const ordered = sortElementsBySeq(elements)
  const byKey = new Map(ordered.map((element) => [element.key, element]))
  const seen = new Set<string>()

  for (const assignment of assignments) {
    const element = byKey.get(assignment.key)
    if (!element) {
      issues.push({
        key: assignment.key,
        seq: 0,
        message: `不能新增或删除要素：未知要素 ${assignment.key}`,
      })
      continue
    }
    if (seen.has(assignment.key)) {
      issues.push({ key: assignment.key, seq: element.seq, message: `P${element.seq} 要素重复` })
      continue
    }
    seen.add(assignment.key)
    const label = `P${element.seq}`
    const primary = assignment.primaryTag ?? null
    const subType = assignment.subType ?? null
    if (primary === null) {
      if (subType) {
        issues.push({
          key: assignment.key,
          seq: element.seq,
          message: `${label} 未选择一级标签时不能填写二级子类型`,
        })
      } else if (mode === 'submit') {
        issues.push({ key: assignment.key, seq: element.seq, message: `${label} 尚未选择一级标签` })
      }
      continue
    }
    if (!isPrimaryTag(primary)) {
      issues.push({
        key: assignment.key,
        seq: element.seq,
        message: `${label} 存在未知一级标签：${String(primary)}`,
      })
      continue
    }
    const allowed = allowedSubTypes(primary)
    if (allowed.length) {
      if (!subType) {
        if (mode === 'submit') {
          issues.push({
            key: assignment.key,
            seq: element.seq,
            message: `${label} 的 ${primary} 必须选择二级子类型`,
          })
        }
      } else if (!allowed.includes(subType)) {
        issues.push({
          key: assignment.key,
          seq: element.seq,
          message: `${label} 的二级子类型 ${String(subType)} 不适用于一级标签 ${primary}`,
        })
      }
    } else if (subType) {
      issues.push({
        key: assignment.key,
        seq: element.seq,
        message: `${label} 的一级标签 ${primary} 不允许二级子类型`,
      })
    }
  }

  for (const element of ordered) {
    if (!seen.has(element.key)) {
      issues.push({
        key: element.key,
        seq: element.seq,
        message: `P${element.seq} 缺少标签分配记录`,
      })
    }
  }
  return issues
}

export function countElementStates(assignments: ReadonlyArray<ElementAssignmentInput>): {
  annotated: number
  incomplete: number
  unassigned: number
} {
  let annotated = 0
  let incomplete = 0
  let unassigned = 0
  for (const assignment of assignments) {
    if (!assignment.primaryTag) unassigned += 1
    else if (isElementComplete(assignment)) annotated += 1
    else incomplete += 1
  }
  return { annotated, incomplete, unassigned }
}

/** 按统一要素顺序整理草稿请求（所有要素 key 都必须出现，可为待分配）。 */
export function buildElementDraftPayload(
  elements: ReadonlyArray<Pick<StageElement, 'key' | 'seq'>>,
  assignments: ReadonlyArray<ElementAssignmentInput>,
): ElementAssignmentInput[] {
  const byKey = new Map(assignments.map((assignment) => [assignment.key, assignment]))
  return sortElementsBySeq(elements).map((element) => {
    const assignment = byKey.get(element.key)
    return {
      key: element.key,
      primaryTag: assignment?.primaryTag ?? null,
      subType: assignment?.subType ?? null,
    } as ElementAssignmentInput
  })
}

/** 完整合法的提交载荷；调用前应已通过 validateElementAssignments(..., 'submit')。 */
export function buildElementSubmitPayload(
  elements: ReadonlyArray<Pick<StageElement, 'key' | 'seq'>>,
  assignments: ReadonlyArray<ElementAssignmentInput>,
): ElementAssignment[] {
  return buildElementDraftPayload(elements, assignments).map((assignment) => ({
    key: assignment.key,
    primaryTag: assignment.primaryTag as PrimaryTag,
    subType: assignment.subType ?? null,
  }))
}

export function cloneRelations(relations: ReadonlyArray<AnnotationRelation>): AnnotationRelation[] {
  return relations.map((relation) => ({
    key: relation.key,
    kind: relation.kind,
    operands: relation.operands.map((operand) => ({ kind: operand.kind, key: operand.key })),
  }))
}

function toTeachingElements(
  elements: ReadonlyArray<Pick<StageElement, 'key' | 'seq'>>,
): TeachingElement[] {
  // 表达式只依赖要素 key 与顺序（P 序号由 seq 派生），start/end/primaryTag 不参与。
  return sortElementsBySeq(elements).map((element, index) => ({
    key: element.key,
    start: index,
    end: index + 1,
    primaryTag: 'IS',
  }))
}

/** 界面/导出表达式：保留操作数录入顺序。 */
export function relationExpressions(
  relations: ReadonlyArray<AnnotationRelation>,
  elements: ReadonlyArray<Pick<StageElement, 'key' | 'seq'>>,
): Map<string, string> {
  return buildRelationExpressions(
    relations as unknown as TeachingRelation[],
    toTeachingElements(elements),
  )
}

/** 差异比对/判对使用的规范化表达式：J/I 操作数按最小要素序号递归排序。 */
export function normalizedRelationExpressions(
  relations: ReadonlyArray<AnnotationRelation>,
  elements: ReadonlyArray<Pick<StageElement, 'key' | 'seq'>>,
): Map<string, string> {
  return buildNormalizedRelationExpressions(
    relations as unknown as TeachingRelation[],
    toTeachingElements(elements),
  )
}

export function normalizeRelationExpression(expression: string): string {
  return expression.replace(/\s+/g, '')
}

/**
 * 校验关系列表（草稿与提交共用同一结构规则，009 BR-02/03/06）：
 * 元数、重复操作数、悬空/前向/自引用、未知类型与标识重复。
 */
export function validateRelations(
  relations: ReadonlyArray<AnnotationRelation>,
  elements: ReadonlyArray<Pick<StageElement, 'key' | 'seq'>>,
): string[] {
  const issues: string[] = []
  const elementKeys = new Set(elements.map((element) => element.key))
  const seenRelationKeys = new Set<string>()
  relations.forEach((relation, index) => {
    const label = `关系 ${index + 1}${relation.key ? `（${relation.key}）` : ''}`
    if (!relation.key || !relation.key.trim()) {
      issues.push(`${label} 缺少标识`)
      return
    }
    if (relation.key.length > 128) {
      issues.push(`${label} 标识超过 128 个字符`)
    }
    if (seenRelationKeys.has(relation.key)) {
      issues.push(`${label} 标识重复`)
      return
    }
    if (!RELATION_RULES[relation.kind]) {
      issues.push(`${label} 存在未知关系类型：${String(relation.kind)}`)
      seenRelationKeys.add(relation.key)
      return
    }
    const rule = RELATION_RULES[relation.kind]
    const operands = relation.operands ?? []
    if (rule.exact !== undefined && operands.length !== rule.exact) {
      issues.push(`${label}：${relation.kind} 必须恰好有 ${rule.exact} 个操作数`)
    }
    if (rule.min !== undefined && operands.length < rule.min) {
      issues.push(`${label}：${relation.kind} 至少需要 ${rule.min} 个操作数`)
    }
    const seenOperands = new Set<string>()
    for (const operand of operands) {
      const operandId = `${operand.kind}:${operand.key}`
      if (seenOperands.has(operandId)) {
        issues.push(`${label} 的操作数重复`)
        continue
      }
      seenOperands.add(operandId)
      if (operand.kind === 'element') {
        if (!elementKeys.has(operand.key)) {
          issues.push(`${label} 引用了不存在的要素：${operand.key}`)
        }
      } else if (operand.kind === 'relation') {
        if (!seenRelationKeys.has(operand.key)) {
          issues.push(`${label} 只能引用在本关系之前已建立的关系：${operand.key}`)
        }
      } else {
        issues.push(`${label} 存在未知操作数类型：${String(operand.kind)}`)
      }
    }
    seenRelationKeys.add(relation.key)
  })
  return issues
}

/** 删除 relationKey 时需一并删除的关系（含自身、传递闭包），按原列表顺序返回。 */
export function cascadeDeleteKeys(
  relations: ReadonlyArray<AnnotationRelation>,
  relationKey: string,
): string[] {
  const doomed = new Set<string>([relationKey])
  let changed = true
  while (changed) {
    changed = false
    for (const relation of relations) {
      if (doomed.has(relation.key)) continue
      if (relation.operands.some((operand) => operand.kind === 'relation' && doomed.has(operand.key))) {
        doomed.add(relation.key)
        changed = true
      }
    }
  }
  return relations.filter((relation) => doomed.has(relation.key)).map((relation) => relation.key)
}

export function relationDependents(
  relations: ReadonlyArray<AnnotationRelation>,
  relationKey: string,
): AnnotationRelation[] {
  const doomed = new Set(cascadeDeleteKeys(relations, relationKey))
  doomed.delete(relationKey)
  return relations.filter((relation) => doomed.has(relation.key))
}

export function nextRelationKey(existing: Iterable<string>): string {
  const used = new Set(existing)
  for (let index = 1; index < 100000; index += 1) {
    const candidate = `R${index}`
    if (!used.has(candidate)) return candidate
  }
  return `R-${Date.now()}`
}

export function relationRuleHint(kind: RelationKind): string {
  const rule = RELATION_RULES[kind]
  if (rule.exact !== undefined) {
    return `${kind} ${relationTypeName(kind)}：恰好 ${rule.exact} 个操作数${rule.ordered ? '，顺序即方向' : ''}`
  }
  return `${kind} ${relationTypeName(kind)}：至少 ${rule.min ?? 2} 个操作数，无方向`
}

export function operandExpression(
  operand: RelationOperand,
  expressions: ReadonlyMap<string, string>,
  elements: ReadonlyArray<Pick<StageElement, 'key' | 'seq'>>,
): string {
  if (operand.kind === 'element') {
    const element = elements.find((candidate) => candidate.key === operand.key)
    return element ? `P${element.seq}` : `?${operand.key}`
  }
  return expressions.get(operand.key) ?? `?${operand.key}`
}

export function operandLabel(operand: RelationOperand, elements: ReadonlyArray<Pick<StageElement, 'key' | 'seq'>>): string {
  if (operand.kind === 'element') {
    const element = elements.find((candidate) => candidate.key === operand.key)
    return element ? `P${element.seq}` : `?${operand.key}`
  }
  return operand.key
}

/** 关系列表每项的可读描述（原序表达式 + 规范化表达式 + 类型名称）。 */
export interface RelationDisplayItem {
  key: string
  kind: RelationKind
  kindName: string
  expression: string
  normalized: string
}

export function relationDisplayList(
  relations: ReadonlyArray<AnnotationRelation>,
  elements: ReadonlyArray<Pick<StageElement, 'key' | 'seq'>>,
): RelationDisplayItem[] {
  const expressions = relationExpressions(relations, elements)
  const normalized = normalizedRelationExpressions(relations, elements)
  return relations.map((relation) => ({
    key: relation.key,
    kind: relation.kind as RelationKind,
    kindName: relationTypeName(relation.kind as RelationKind),
    expression: expressions.get(relation.key) ?? `${relation.kind}(?)`,
    normalized: normalized.get(relation.key) ?? `${relation.kind}(?)`,
  }))
}

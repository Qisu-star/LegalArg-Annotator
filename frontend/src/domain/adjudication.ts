/**
 * 010/011 裁定工作台前端领域辅助：从服务端裁定详情恢复拼装状态、维护
 * 切割边界/要素标签/关系差异的选择与手动编辑、整份采纳、来源与草稿载荷构造。
 *
 * 口径：客户端提交完整/打草稿的 result，来源映射由服务端在确认时推导；
 * 本地 selections/edits 仅用于恢复与审计展示。
 */
import type { components } from '@/api/schema'
import {
  cloneRelations,
  labelsForSelection,
  nextRelationKey,
  normalizedRelationExpressions,
  relationExpressions,
  sortElementsBySeq,
  validateElementAssignments,
  validateRelations,
  type AnnotationRelation,
  type ElementAssignmentInput,
  type PrimaryTag,
  type StageElement,
  type SubType,
} from './annotation'
import { validateCuttingUnits } from './cutting'

type Schemas = components['schemas']

export type AdjudicationStage = 'cutting' | 'element' | 'relation'
export type AdjudicationSubmission = Schemas['AdjudicationSubmission']
export type AdjudicationElementDiff = Schemas['ElementDiff']
export type AdjudicationRelationDiff = Schemas['RelationDiff']
export type AdjudicationCuttingBoundaryDiff = Schemas['CuttingBoundaryDiff']
export type AdjudicationConsistency = Schemas['ConsistencySummary']
export type AdjudicationDetailData = Schemas['AdjudicationDetail']
export type AdjudicationPendingData = Schemas['AdjudicationPending']
export type AdjudicationResultRequestData = Schemas['AdjudicationResultRequest']
export type AdjudicationDraftPayload = Schemas['AdjudicationDraftRequest']
export type AdjudicationDocument = Schemas['WorkbenchDocument']
export type AdjudicationSourceMapping = Schemas['SourceMapping']

export interface CuttingUnitRangeLite {
  start: number
  end: number
}

export interface CuttingBoundarySelection {
  kind: 'cutting-boundary'
  diffId: string
  position: number
  include: boolean
}

/** optionIndex = -1 表示恢复基底取值。 */
export interface ElementOptionSelection {
  kind: 'element'
  diffId: string
  key: string
  optionIndex: number
}

export interface RelationDiffSelection {
  kind: 'relation'
  diffId: string
  include: boolean
  versionId?: string
}

export type AdjudicationSelection =
  | CuttingBoundarySelection
  | ElementOptionSelection
  | RelationDiffSelection

export interface AdjudicationState {
  baseVersionId: string
  adoptedVersionId: string | null
  units: CuttingUnitRangeLite[]
  elements: ElementAssignmentInput[]
  relations: AnnotationRelation[]
  layout: Record<string, unknown> | null
  selections: AdjudicationSelection[]
  edits: Record<string, unknown>[]
}

export function stageLabel(stage: AdjudicationStage | string): string {
  if (stage === 'cutting') return '切割'
  if (stage === 'element') return '要素'
  if (stage === 'relation') return '关系'
  return String(stage)
}

export function sortSubmissions(submissions: ReadonlyArray<AdjudicationSubmission>): AdjudicationSubmission[] {
  return [...submissions].sort((left, right) => left.submittedAt.localeCompare(right.submittedAt))
}

export function findSubmission(
  submissions: ReadonlyArray<AdjudicationSubmission>,
  versionId: string | null | undefined,
): AdjudicationSubmission | null {
  if (!versionId) return null
  return submissions.find((submission) => submission.versionId === versionId) ?? null
}

export function submissionUnits(submission: AdjudicationSubmission | null): CuttingUnitRangeLite[] {
  if (!submission?.units) return []
  return [...submission.units]
    .sort((left, right) => left.seq - right.seq)
    .map((unit) => ({ start: unit.start, end: unit.end }))
}

export function submissionElements(submission: AdjudicationSubmission | null): ElementAssignmentInput[] {
  if (!submission?.elements) return []
  return submission.elements.map((element) => ({
    key: element.key,
    primaryTag: element.primaryTag ?? null,
    subType: element.subType ?? null,
  }))
}

export function submissionRelations(submission: AdjudicationSubmission | null): AnnotationRelation[] {
  return submission?.relations ? cloneRelations(submission.relations) : []
}

export function submissionLayout(submission: AdjudicationSubmission | null): Record<string, unknown> | null {
  return submission?.layout ?? null
}

/** 统一要素快照：优先服务端提供的统一切割/要素快照，缺失时退回提交内顺序。 */
export function elementUniverseFromPending(pending: AdjudicationPendingData): Array<{ key: string; seq: number }> {
  return sortElementsBySeq(pending.elements ?? []).map((element) => ({
    key: element.key,
    seq: element.seq,
  }))
}

export function elementUniverseFromDetail(
  detail: AdjudicationDetailData,
  fallback: ReadonlyArray<{ key: string; seq: number }> = [],
): Array<{ key: string; seq: number }> {
  const previewElements = detail.preview?.elements ?? []
  if (previewElements.length) {
    return sortElementsBySeq(previewElements).map((element) => ({ key: element.key, seq: element.seq }))
  }
  if (fallback.length) return sortElementsBySeq(fallback).map((element) => ({ key: element.key, seq: element.seq }))
  const first = detail.submissions.find((submission) => (submission.elements ?? []).length > 0)
  if (first?.elements) {
    return first.elements.map((element, index) => ({ key: element.key, seq: index + 1 }))
  }
  return []
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function normalizeSelections(value: unknown): AdjudicationSelection[] {
  if (!Array.isArray(value)) return []
  const selections: AdjudicationSelection[] = []
  for (const item of value) {
    if (!isRecord(item)) continue
    if (
      item.kind === 'cutting-boundary' &&
      typeof item.diffId === 'string' &&
      typeof item.position === 'number' &&
      typeof item.include === 'boolean'
    ) {
      selections.push({
        kind: 'cutting-boundary',
        diffId: item.diffId,
        position: item.position,
        include: item.include,
      })
    } else if (
      item.kind === 'element' &&
      typeof item.diffId === 'string' &&
      typeof item.key === 'string' &&
      typeof item.optionIndex === 'number'
    ) {
      selections.push({
        kind: 'element',
        diffId: item.diffId,
        key: item.key,
        optionIndex: item.optionIndex,
      })
    } else if (
      item.kind === 'relation' &&
      typeof item.diffId === 'string' &&
      typeof item.include === 'boolean'
    ) {
      selections.push({
        kind: 'relation',
        diffId: item.diffId,
        include: item.include,
        versionId: typeof item.versionId === 'string' ? item.versionId : undefined,
      })
    }
  }
  return selections
}

export function normalizeEdits(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return []
  return value.filter(isRecord).map((record) => ({ ...record }))
}

export function submissionContentEquals(
  stage: AdjudicationStage,
  state: Pick<AdjudicationState, 'units' | 'elements' | 'relations' | 'layout'>,
  submission: AdjudicationSubmission,
  universe: ReadonlyArray<{ key: string; seq: number }>,
): boolean {
  if (stage === 'cutting') {
    const left = state.units.map((unit) => `${unit.start}:${unit.end}`).join('|')
    const right = submissionUnits(submission)
      .map((unit) => `${unit.start}:${unit.end}`)
      .join('|')
    return left === right
  }
  if (stage === 'element') {
    const map = new Map(state.elements.map((element) => [element.key, element]))
    const baseMap = new Map(submissionElements(submission).map((element) => [element.key, element]))
    return universe.every(({ key }) => {
      const current = map.get(key)
      const other = baseMap.get(key)
      return (
        (current?.primaryTag ?? null) === (other?.primaryTag ?? null) &&
        (current?.subType ?? null) === (other?.subType ?? null)
      )
    })
  }
  const normalizeSet = (relations: ReadonlyArray<AnnotationRelation>): string[] =>
    [...relationExpressionSet(relations, universe)].sort()
  const leftSet = normalizeSet(state.relations)
  const rightSet = normalizeSet(submissionRelations(submission))
  return (
    JSON.stringify(leftSet) === JSON.stringify(rightSet) &&
    JSON.stringify(state.layout ?? null) === JSON.stringify(submissionLayout(submission))
  )
}

export function stateFromDetail(
  detail: AdjudicationDetailData,
  fallbackElements: ReadonlyArray<{ key: string; seq: number }> = [],
): AdjudicationState {
  const stage = detail.stage as AdjudicationStage
  const universe = elementUniverseFromDetail(detail, fallbackElements)
  const base =
    findSubmission(detail.submissions, detail.baseVersionId) ?? detail.submissions[0] ?? null
  const result = detail.result ?? null

  let units: CuttingUnitRangeLite[] = []
  let elements: ElementAssignmentInput[] = []
  let relations: AnnotationRelation[] = []
  let layout: Record<string, unknown> | null = null

  if (stage === 'cutting') {
    units = (result?.units ?? submissionUnits(base)).map((unit) => ({
      start: unit.start,
      end: unit.end,
    }))
  } else if (stage === 'element') {
    const source = result?.elements ?? submissionElements(base)
    const byKey = new Map(source.map((element) => [element.key, element]))
    elements = universe.map(({ key }) => {
      const value = byKey.get(key)
      return {
        key,
        primaryTag: value?.primaryTag ?? null,
        subType: value?.subType ?? null,
      }
    })
  } else {
    relations = cloneRelations(result?.relations ?? submissionRelations(base))
    layout = result ? (result.layout ?? null) : submissionLayout(base)
  }

  const state: AdjudicationState = {
    baseVersionId: base?.versionId ?? detail.baseVersionId,
    adoptedVersionId: null,
    units,
    elements,
    relations,
    layout,
    selections: normalizeSelections(detail.selections),
    edits: normalizeEdits(detail.edits),
  }
  if (result) {
    const matched = detail.submissions.find((submission) =>
      submissionContentEquals(stage, state, submission, universe),
    )
    if (matched && matched.versionId !== state.baseVersionId) state.adoptedVersionId = matched.versionId
  }
  return state
}

// ---------------------------------------------------------------------------
// 一致率与状态
// ---------------------------------------------------------------------------

export function allSubmissionsConsistent(consistency: AdjudicationConsistency): boolean {
  if (consistency.submissionCount <= 1) return true
  return consistency.pairwise.length > 0 && consistency.pairwise.every((pair) => pair.score >= 1)
}

export function cuttingThresholdBlocked(
  stage: AdjudicationStage,
  consistency: AdjudicationConsistency,
): boolean {
  return (
    stage === 'cutting' &&
    consistency.submissionCount >= 2 &&
    consistency.cuttingThresholdMet !== true
  )
}

export function consistencyRateText(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return `${Number((value * 100).toFixed(1))}%`
}

// ---------------------------------------------------------------------------
// 切割
// ---------------------------------------------------------------------------

export function unitBoundarySet(units: ReadonlyArray<CuttingUnitRangeLite>): Set<number> {
  const boundaries = new Set<number>()
  for (const unit of units) {
    boundaries.add(unit.start)
    boundaries.add(unit.end)
  }
  return boundaries
}

export function cuttingBaseHasBoundary(
  baseUnits: ReadonlyArray<CuttingUnitRangeLite>,
  position: number,
): boolean {
  return unitBoundarySet(baseUnits).has(position)
}

/** 在 position 处拆分包含它的单元；已是边界或不在单元内部时保持不变。 */
export function splitUnitsAt(
  units: ReadonlyArray<CuttingUnitRangeLite>,
  position: number,
): CuttingUnitRangeLite[] {
  const next: CuttingUnitRangeLite[] = []
  for (const unit of units) {
    if (unit.start < position && position < unit.end) {
      next.push({ start: unit.start, end: position }, { start: position, end: unit.end })
    } else {
      next.push({ start: unit.start, end: unit.end })
    }
  }
  return next
}

/** 在 position 处合并相邻单元（前一单元 end 与后一单元 start 均为 position）。 */
export function mergeUnitsAt(
  units: ReadonlyArray<CuttingUnitRangeLite>,
  position: number,
): CuttingUnitRangeLite[] {
  const next: CuttingUnitRangeLite[] = []
  for (const unit of units) {
    const last = next[next.length - 1]
    if (last && last.end === position && unit.start === position) {
      last.end = unit.end
    } else {
      next.push({ start: unit.start, end: unit.end })
    }
  }
  return next
}

export function replaceSelection(
  selections: ReadonlyArray<AdjudicationSelection>,
  next: AdjudicationSelection,
): AdjudicationSelection[] {
  return [...selections.filter((selection) => selection.diffId !== next.diffId), next]
}

export function removeCuttingSelection(
  selections: ReadonlyArray<AdjudicationSelection>,
  position: number,
): AdjudicationSelection[] {
  return selections.filter(
    (selection) => !(selection.kind === 'cutting-boundary' && selection.position === position),
  )
}

export function selectCuttingBoundary(
  state: AdjudicationState,
  diff: AdjudicationCuttingBoundaryDiff,
  include: boolean,
): AdjudicationState {
  const units = include
    ? splitUnitsAt(state.units, diff.position)
    : mergeUnitsAt(state.units, diff.position)
  return {
    ...state,
    units,
    adoptedVersionId: null,
    selections: replaceSelection(state.selections, {
      kind: 'cutting-boundary',
      diffId: diff.id,
      position: diff.position,
      include,
    }),
  }
}

/** 当前拼装结果是否包含该差异边界（以当前预览单元为准）。 */
export function cuttingBoundaryCurrentInclude(
  state: AdjudicationState,
  diff: AdjudicationCuttingBoundaryDiff,
): boolean {
  return unitBoundarySet(state.units).has(diff.position)
}

export function applyCuttingSplit(state: AdjudicationState, position: number): AdjudicationState {
  return {
    ...state,
    units: splitUnitsAt(state.units, position),
    adoptedVersionId: null,
    selections: removeCuttingSelection(state.selections, position),
    edits: [...state.edits, { kind: 'cutting-split', position }],
  }
}

export function applyCuttingMerge(state: AdjudicationState, position: number): AdjudicationState {
  return {
    ...state,
    units: mergeUnitsAt(state.units, position),
    adoptedVersionId: null,
    selections: removeCuttingSelection(state.selections, position),
    edits: [...state.edits, { kind: 'cutting-merge', position }],
  }
}

export function validateCuttingState(
  units: ReadonlyArray<CuttingUnitRangeLite>,
  rangeStart: number,
  rangeEnd: number,
): string[] {
  const validation = validateCuttingUnits(units, rangeStart, rangeEnd)
  return validation.valid ? [] : [validation.message]
}

// ---------------------------------------------------------------------------
// 要素
// ---------------------------------------------------------------------------

export function elementDefaultOptionIndex(
  diff: AdjudicationElementDiff,
  base: AdjudicationSubmission | null,
): number {
  const baseElement = submissionElements(base).find((element) => element.key === diff.key)
  const primary = baseElement?.primaryTag ?? null
  const subType = baseElement?.subType ?? null
  const index = diff.options.findIndex(
    (option) => (option.primaryTag ?? null) === primary && (option.subType ?? null) === subType,
  )
  return index
}

export function elementCurrentOptionIndex(
  state: AdjudicationState,
  diff: AdjudicationElementDiff,
): number {
  const current = state.elements.find((element) => element.key === diff.key)
  const primary = current?.primaryTag ?? null
  const subType = current?.subType ?? null
  return diff.options.findIndex(
    (option) => (option.primaryTag ?? null) === primary && (option.subType ?? null) === subType,
  )
}

export function selectElementOption(
  state: AdjudicationState,
  diff: AdjudicationElementDiff,
  optionIndex: number,
  base: AdjudicationSubmission | null,
): AdjudicationState {
  let primaryTag: PrimaryTag | null = null
  let subType: SubType | null = null
  if (optionIndex < 0) {
    const baseElement = submissionElements(base).find((element) => element.key === diff.key)
    primaryTag = baseElement?.primaryTag ?? null
    subType = baseElement?.subType ?? null
  } else {
    const option = diff.options[optionIndex]
    if (!option) return state
    primaryTag = (option.primaryTag ?? null) as PrimaryTag | null
    subType = (option.subType ?? null) as SubType | null
  }
  return {
    ...state,
    adoptedVersionId: null,
    elements: state.elements.map((element) =>
      element.key === diff.key ? { key: element.key, primaryTag, subType } : element,
    ),
    selections: replaceSelection(state.selections, {
      kind: 'element',
      diffId: diff.id,
      key: diff.key,
      optionIndex,
    }),
  }
}

export function applyElementLabels(
  state: AdjudicationState,
  key: string,
  primaryTag: string | null | undefined,
  subType: string | null | undefined,
): AdjudicationState {
  const normalized = labelsForSelection(primaryTag, subType)
  return {
    ...state,
    adoptedVersionId: null,
    elements: state.elements.map((element) =>
      element.key === key
        ? { key: element.key, primaryTag: normalized.primaryTag, subType: normalized.subType }
        : element,
    ),
    selections: state.selections.filter(
      (selection) => !(selection.kind === 'element' && selection.key === key),
    ),
    edits: [
      ...state.edits,
      {
        kind: 'element-labels',
        key,
        primaryTag: normalized.primaryTag,
        subType: normalized.subType,
      },
    ],
  }
}

export function validateElementState(
  state: AdjudicationState,
  universe: ReadonlyArray<{ key: string; seq: number }>,
  mode: 'draft' | 'submit',
): string[] {
  return validateElementAssignments(state.elements, universe, mode).map((issue) => issue.message)
}

// ---------------------------------------------------------------------------
// 关系
// ---------------------------------------------------------------------------

export function normalizedExpressionKey(expression: string): string {
  return expression.replace(/\s+/g, '')
}

export function relationExpressionSet(
  relations: ReadonlyArray<AnnotationRelation>,
  elements: ReadonlyArray<{ key: string; seq: number }>,
): Set<string> {
  return new Set(
    [...normalizedRelationExpressions(relations, elements).values()].map(normalizedExpressionKey),
  )
}

export function relationOriginalExpressions(
  relations: ReadonlyArray<AnnotationRelation>,
  elements: ReadonlyArray<{ key: string; seq: number }>,
): Map<string, string> {
  return relationExpressions(relations, elements)
}

export function relationDiffInBase(
  diff: AdjudicationRelationDiff,
  base: AdjudicationSubmission | null,
  elements: ReadonlyArray<{ key: string; seq: number }>,
): boolean {
  return relationExpressionSet(submissionRelations(base), elements).has(
    normalizedExpressionKey(diff.normalizedExpression),
  )
}

export function relationDiffPresentInState(
  state: AdjudicationState,
  diff: AdjudicationRelationDiff,
  elements: ReadonlyArray<{ key: string; seq: number }>,
): boolean {
  return relationExpressionSet(state.relations, elements).has(
    normalizedExpressionKey(diff.normalizedExpression),
  )
}

export function relationDiffCurrentInclude(
  state: AdjudicationState,
  diff: AdjudicationRelationDiff,
  _base: AdjudicationSubmission | null,
  elements: ReadonlyArray<{ key: string; seq: number }>,
): boolean {
  return relationDiffPresentInState(state, diff, elements)
}

function sameRelationShape(left: AnnotationRelation, right: AnnotationRelation): boolean {
  return (
    left.kind === right.kind &&
    left.operands.length === right.operands.length &&
    left.operands.every(
      (operand, index) =>
        operand.kind === right.operands[index].kind && operand.key === right.operands[index].key,
    )
  )
}

/**
 * 把 sourceRelations 中 rootKeys 及其操作数依赖的关系复制到 target 中。
 * 同 key 同结构视为已存在；同 key 不同结构时改用新 key 并重映射嵌套引用。
 */
export function addRelationClosure(
  target: ReadonlyArray<AnnotationRelation>,
  sourceRelations: ReadonlyArray<AnnotationRelation>,
  rootKeys: ReadonlyArray<string>,
  equivalents: ReadonlyMap<string, string> = new Map(),
): AnnotationRelation[] {
  const result = cloneRelations(target)
  const sourceByKey = new Map(sourceRelations.map((relation) => [relation.key, relation]))
  const remapped = new Map<string, string>()
  const resolved = new Set<string>()

  function resolveKey(sourceKey: string, source: AnnotationRelation): string {
    const existingMapped = remapped.get(sourceKey)
    if (existingMapped) return existingMapped
    const used = new Set([
      ...result.map((relation) => relation.key),
      ...sourceRelations.map((relation) => relation.key),
    ])
    const sameKeyTarget = result.find((relation) => relation.key === sourceKey)
    let key = sourceKey
    if (sameKeyTarget && !sameRelationShape(sameKeyTarget, source)) {
      key = nextRelationKey(used)
    } else if (!sameKeyTarget) {
      key = sourceKey
    }
    remapped.set(sourceKey, key)
    return key
  }

  function copy(sourceKey: string): string | null {
    const source = sourceByKey.get(sourceKey)
    if (!source) return null
    const equivalent = equivalents.get(sourceKey)
    if (equivalent) {
      remapped.set(sourceKey, equivalent)
      resolved.add(sourceKey)
      return equivalent
    }
    if (resolved.has(sourceKey)) return remapped.get(sourceKey) ?? sourceKey
    resolved.add(sourceKey)
    const targetKey = resolveKey(sourceKey, source)
    const existing = result.find((relation) => relation.key === targetKey)
    if (existing && sameRelationShape(existing, source)) return targetKey
    const operands = source.operands.map((operand) => {
      if (operand.kind !== 'relation') return { kind: operand.kind, key: operand.key }
      const child = sourceByKey.get(operand.key)
      if (!child) return { kind: operand.kind, key: operand.key }
      return { kind: operand.kind, key: copy(operand.key) ?? operand.key }
    })
    const copyRelation: AnnotationRelation = { key: targetKey, kind: source.kind, operands }
    const collisionIndex = result.findIndex((relation) => relation.key === targetKey)
    if (collisionIndex >= 0) {
      if (!sameRelationShape(result[collisionIndex], copyRelation)) return targetKey
      result[collisionIndex] = copyRelation
    } else {
      result.push(copyRelation)
    }
    return targetKey
  }

  for (const key of rootKeys) copy(key)
  return result
}

function relationsInSubmissionForExpression(
  submission: AdjudicationSubmission | null,
  normalizedExpression: string,
  elements: ReadonlyArray<{ key: string; seq: number }>,
): AnnotationRelation[] {
  const relations = submissionRelations(submission)
  const normalized = normalizedRelationExpressions(relations, elements)
  const target = normalizedExpressionKey(normalizedExpression)
  return relations.filter((relation) => normalizedExpressionKey(normalized.get(relation.key) ?? '') === target)
}

export function includeRelationFromSubmission(
  state: AdjudicationState,
  diff: AdjudicationRelationDiff,
  submission: AdjudicationSubmission,
  elements: ReadonlyArray<{ key: string; seq: number }>,
): AdjudicationState {
  const matches = relationsInSubmissionForExpression(
    submission,
    diff.normalizedExpression,
    elements,
  )
  if (matches.length === 0) {
    return {
      ...state,
      selections: replaceSelection(state.selections, {
        kind: 'relation',
        diffId: diff.id,
        include: false,
        versionId: submission.versionId,
      }),
    }
  }
  const relations = addRelationClosure(
    state.relations,
    submissionRelations(submission),
    matches.map((relation) => relation.key),
    equivalentSourceKeys(state.relations, submission, elements),
  )
  return {
    ...state,
    adoptedVersionId: null,
    relations,
    selections: replaceSelection(state.selections, {
      kind: 'relation',
      diffId: diff.id,
      include: true,
      versionId: submission.versionId,
    }),
  }
}

/**
 * 源版本中与当前结果已有关系「规范化表达式等价」的关系 key 映射到现有 key，
 * 避免补入嵌套依赖时产生语义重复的关系。
 */
function equivalentSourceKeys(
  targetRelations: ReadonlyArray<AnnotationRelation>,
  submission: AdjudicationSubmission,
  elements: ReadonlyArray<{ key: string; seq: number }>,
): Map<string, string> {
  const targetByExpression = new Map<string, string>()
  for (const [key, expression] of normalizedRelationExpressions(targetRelations, elements)) {
    targetByExpression.set(normalizedExpressionKey(expression), key)
  }
  const sourceRelations = submissionRelations(submission)
  const sourceNormalized = normalizedRelationExpressions(sourceRelations, elements)
  const equivalents = new Map<string, string>()
  for (const relation of sourceRelations) {
    const expression = sourceNormalized.get(relation.key)
    if (!expression) continue
    const existing = targetByExpression.get(normalizedExpressionKey(expression))
    if (existing) equivalents.set(relation.key, existing)
  }
  return equivalents
}

export function excludeRelationExpression(
  state: AdjudicationState,
  diff: AdjudicationRelationDiff,
  elements: ReadonlyArray<{ key: string; seq: number }>,
): AdjudicationState {
  const normalized = normalizedRelationExpressions(state.relations, elements)
  const target = normalizedExpressionKey(diff.normalizedExpression)
  const doomed = new Set(
    state.relations
      .filter((relation) => normalizedExpressionKey(normalized.get(relation.key) ?? '') === target)
      .map((relation) => relation.key),
  )
  let changed = doomed.size > 0
  while (changed) {
    changed = false
    for (const relation of state.relations) {
      if (doomed.has(relation.key)) continue
      if (relation.operands.some((operand) => operand.kind === 'relation' && doomed.has(operand.key))) {
        doomed.add(relation.key)
        changed = true
      }
    }
  }
  return {
    ...state,
    adoptedVersionId: null,
    relations: state.relations.filter((relation) => !doomed.has(relation.key)),
    selections: replaceSelection(state.selections, {
      kind: 'relation',
      diffId: diff.id,
      include: false,
    }),
  }
}

/** 差异项恢复为基底做法：基底包含则从基底补齐，不包含则移除。 */
export function resetRelationDiff(
  state: AdjudicationState,
  diff: AdjudicationRelationDiff,
  base: AdjudicationSubmission | null,
  elements: ReadonlyArray<{ key: string; seq: number }>,
): AdjudicationState {
  const cleared: AdjudicationState = {
    ...state,
    selections: state.selections.filter((selection) => selection.diffId !== diff.id),
  }
  if (!base) return cleared
  if (relationDiffInBase(diff, base, elements)) {
    const included = includeRelationFromSubmission(cleared, diff, base, elements)
    return {
      ...included,
      selections: included.selections.filter((selection) => selection.diffId !== diff.id),
    }
  }
  const excluded = excludeRelationExpression(cleared, diff, elements)
  return {
    ...excluded,
    selections: excluded.selections.filter((selection) => selection.diffId !== diff.id),
  }
}

export function applyRelationAdd(
  state: AdjudicationState,
  relation: AnnotationRelation,
  elements: ReadonlyArray<{ key: string; seq: number }>,
): AdjudicationState {
  return {
    ...state,
    adoptedVersionId: null,
    relations: [...state.relations, cloneRelations([relation])[0]],
    selections: state.selections.filter((selection) => selection.kind !== 'relation'),
    edits: [...state.edits, { kind: 'relation-add', key: relation.key, relationKind: relation.kind }],
  }
}

export function applyRelationDelete(
  state: AdjudicationState,
  relationKey: string,
): AdjudicationState {
  const doomed = new Set<string>([relationKey])
  let changed = true
  while (changed) {
    changed = false
    for (const relation of state.relations) {
      if (doomed.has(relation.key)) continue
      if (relation.operands.some((operand) => operand.kind === 'relation' && doomed.has(operand.key))) {
        doomed.add(relation.key)
        changed = true
      }
    }
  }
  return {
    ...state,
    adoptedVersionId: null,
    relations: state.relations.filter((relation) => !doomed.has(relation.key)),
    selections: state.selections.filter((selection) => selection.kind !== 'relation'),
    edits: [...state.edits, { kind: 'relation-delete', keys: [...doomed] }],
  }
}

export function validateRelationState(
  state: AdjudicationState,
  elements: ReadonlyArray<{ key: string; seq: number }>,
): string[] {
  return validateRelations(state.relations, elements)
}

// ---------------------------------------------------------------------------
// 整份采纳
// ---------------------------------------------------------------------------

export function adoptSubmission(
  state: AdjudicationState,
  stage: AdjudicationStage,
  submission: AdjudicationSubmission,
  universe: ReadonlyArray<{ key: string; seq: number }>,
): AdjudicationState {
  if (stage === 'cutting') {
    return {
      ...state,
      adoptedVersionId: submission.versionId,
      units: submissionUnits(submission),
      selections: [],
      edits: [],
    }
  }
  if (stage === 'element') {
    const source = new Map(submissionElements(submission).map((element) => [element.key, element]))
    return {
      ...state,
      adoptedVersionId: submission.versionId,
      elements: universe.map(({ key }) => {
        const value = source.get(key)
        return {
          key,
          primaryTag: value?.primaryTag ?? null,
          subType: value?.subType ?? null,
        }
      }),
      selections: [],
      edits: [],
    }
  }
  return {
    ...state,
    adoptedVersionId: submission.versionId,
    relations: submissionRelations(submission),
    layout: submissionLayout(submission),
    selections: [],
    edits: [],
  }
}

// ---------------------------------------------------------------------------
// 校验与草稿/提交载荷
// ---------------------------------------------------------------------------

export interface AdjudicationValidation {
  valid: boolean
  issues: string[]
}

export function validateAdjudicationState(
  stage: AdjudicationStage,
  state: AdjudicationState,
  context: {
    document: AdjudicationDocument
    universe: ReadonlyArray<{ key: string; seq: number }>
  },
): AdjudicationValidation {
  let issues: string[] = []
  if (stage === 'cutting') {
    issues = validateCuttingState(
      state.units,
      context.document.reasoningStart,
      context.document.reasoningEnd,
    )
  } else if (stage === 'element') {
    issues = validateElementState(state, context.universe, 'submit')
  } else {
    issues = validateRelationState(state, context.universe)
  }
  return { valid: issues.length === 0, issues }
}

export function buildDraftPayload(
  stage: AdjudicationStage,
  state: AdjudicationState,
): AdjudicationDraftPayload {
  const result: AdjudicationResultRequestData = {}
  if (stage === 'cutting') {
    result.units = state.units.map((unit) => ({ start: unit.start, end: unit.end }))
  } else if (stage === 'element') {
    result.elements = state.elements.map((element) => ({
      key: element.key,
      primaryTag: (element.primaryTag ?? null) as PrimaryTag | null,
      subType: (element.subType ?? null) as SubType | null,
    }))
  } else {
    result.relations = cloneRelations(state.relations)
    result.layout = state.layout ?? null
  }
  return {
    result,
    selections: state.selections.map((selection) => ({ ...selection })) as unknown as Record<
      string,
      unknown
    >[],
    edits: state.edits.map((edit) => ({ ...edit })),
  }
}

export function stageShortHint(stage: AdjudicationStage | string): string {
  if (stage === 'cutting') return '可补充、拆分、合并切割单元并纠正边界'
  if (stage === 'element') return '只能调整一级/二级标签，不能增删要素或改边界'
  if (stage === 'relation') return '可调整、新增或删除关系，并可拖动节点调整布局'
  return ''
}

/** 展示用：对任意版本取其阶段内容摘要，供对比面板与差异列表复用。 */
export interface SubmissionView {
  versionId: string
  authorName: string
  submittedAt: string
  stage: AdjudicationStage
  units: Array<CuttingUnitRangeLite & { key?: string; seq?: number }>
  elements: ElementAssignmentInput[]
  relations: AnnotationRelation[]
  layout: Record<string, unknown> | null
}

export function submissionTextList(submissions: ReadonlyArray<AdjudicationSubmission>): SubmissionView[] {
  return submissions.map((submission) => ({
    versionId: submission.versionId,
    authorName: submission.authorName,
    submittedAt: submission.submittedAt,
    stage: submission.stage as AdjudicationStage,
    units: submission.units ?? [],
    elements: submissionElements(submission),
    relations: submissionRelations(submission),
    layout: submissionLayout(submission),
  }))
}

export function elementUniverseFromElements(elements: ReadonlyArray<StageElement>): Array<{ key: string; seq: number }> {
  return sortElementsBySeq(elements).map((element) => ({ key: element.key, seq: element.seq }))
}

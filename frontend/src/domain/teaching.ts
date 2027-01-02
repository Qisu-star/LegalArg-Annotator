import { deriveCandidateBoundaries } from './cutting'

export type HomeworkType = 'element' | 'relation'
export type TeachingRole = 'teacher' | 'student'
export type RelationKind = 'S' | 'A' | 'J' | 'M' | 'I'

export interface TagDef {
  code: string
  name: string
}

export interface RelationTypeDef extends TagDef {
  code: RelationKind
}

export const NON_PROPOSITION_TAGS: TagDef[] = [
  { code: 'IS', name: '争议焦点' },
  { code: 'AS', name: '态度声明' },
  { code: 'SS', name: '总结性陈述' },
  { code: 'JG', name: '判决依据' },
  { code: 'JD', name: '判决结果' },
  { code: 'Non-O', name: '其它非论证成分' },
]

export const PROPOSITION_TAGS: TagDef[] = [
  { code: 'GM', name: '一般规范判断' },
  { code: 'SM', name: '个别规范判断' },
  { code: 'GF', name: '一般事实判断' },
  { code: 'SF', name: '个别事实判断' },
]

/** 仅 GM 与 SM 有子类型；合同及合同解释属于 SM（SM-C），不存在 GM-C。 */
export const SUB_TYPES: Record<string, TagDef[]> = {
  GM: [
    { code: 'GM-L', name: '法律条文' },
    { code: 'GM-I', name: '法律解释' },
    { code: 'GM-U', name: '习惯与行业惯例' },
    { code: 'GM-M', name: '道德与价值观念' },
    { code: 'GM-O', name: '其他规范判断' },
  ],
  SM: [
    { code: 'SM', name: '普通个别规范判断' },
    { code: 'SM-C', name: '合同及合同解释' },
  ],
}

export const RELATION_TYPES: RelationTypeDef[] = [
  { code: 'S', name: '支持' },
  { code: 'A', name: '反对' },
  { code: 'J', name: '组合' },
  { code: 'M', name: '匹配' },
  { code: 'I', name: '同一' },
]

export const RELATION_RULES: Record<RelationKind, { exact?: number; min?: number; ordered: boolean }> = {
  S: { exact: 2, ordered: true },
  A: { exact: 2, ordered: true },
  J: { min: 2, ordered: false },
  M: { exact: 2, ordered: true },
  I: { min: 2, ordered: false },
}

const ALL_TAGS: TagDef[] = [
  ...NON_PROPOSITION_TAGS,
  ...PROPOSITION_TAGS,
  ...Object.values(SUB_TYPES).flat(),
]

export function tagName(code: string): string {
  return ALL_TAGS.find((tag) => tag.code === code)?.name ?? code
}

export function subTypeName(code: string): string {
  return ALL_TAGS.find((tag) => tag.code === code)?.name ?? code
}

export function relationTypeName(code: RelationKind): string {
  return RELATION_TYPES.find((item) => item.code === code)?.name ?? code
}

export function subTypesForTag(primaryTag: string): TagDef[] {
  return SUB_TYPES[primaryTag] ?? []
}

export function requiresSubType(primaryTag: string): boolean {
  return subTypesForTag(primaryTag).length > 0
}

export function teachingRoleOf(permissions: readonly string[]): TeachingRole | null {
  if (permissions.includes('teacher')) return 'teacher'
  if (permissions.includes('student')) return 'student'
  return null
}

/** 教学模板的文书：全文 + 裁判理由范围 + 预切边界（绝对 UTF-16 偏移）。 */
export interface TeachingDocument {
  name: string
  fullText: string
  reasoningStart: number
  reasoningEnd: number
  precutBoundaries: number[]
}

export interface TeachingSegment {
  key: string
  index: number
  start: number
  end: number
  text: string
}

export interface TeachingElement {
  key: string
  start: number
  end: number
  primaryTag: string
  subType?: string
}

export interface RelationOperand {
  kind: 'element' | 'relation'
  key: string
}

export interface TeachingRelation {
  key: string
  kind: RelationKind
  operands: RelationOperand[]
}

export interface TeachingAnswer {
  elements: TeachingElement[]
  relations: TeachingRelation[]
}

export interface HomeworkGuide {
  id: string
  name: string
  version: string
}

export interface HomeworkSummary {
  id: string
  title: string
  type: HomeworkType
  status: 'published'
  createdAt: string
  guideName: string
  guideVersion: string
  submittedCount?: number
  submitted?: boolean
  score?: number | null
}

export interface HomeworkDetail {
  id: string
  title: string
  type: HomeworkType
  status: 'published'
  createdAt: string
  guide: HomeworkGuide
  document: TeachingDocument
  /** 关系作业由教师指定的固定要素集合；命题作业学生自行组选，不返回参考答案。 */
  elements?: TeachingElement[]
  /** 仅教师视角返回；学生提交前不返回参考答案（015 BR-06）。 */
  referenceAnswer?: TeachingAnswer
  submitted?: boolean
}

export interface HomeworkResult {
  homeworkId: string
  type: HomeworkType
  score: number
  submittedAt: string
  referenceAnswer: TeachingAnswer
  studentAnswer: TeachingAnswer
}

export interface HomeworkStats {
  homeworkId: string
  title: string
  type: HomeworkType
  submittedCount: number
  averageScore: number | null
}

export interface HomeworkDraftInput {
  title: string
  type: HomeworkType
  guideId: string
  answer: TeachingAnswer
}

export function derivePrecutBoundaries(reasoningText: string, baseOffset: number): number[] {
  return deriveCandidateBoundaries(reasoningText, baseOffset)
    .filter((boundary) => boundary.kind === 'primary')
    .map((boundary) => boundary.position)
}

export function buildPrecutSegments(document: TeachingDocument): TeachingSegment[] {
  const { reasoningStart: start, reasoningEnd: end, precutBoundaries, fullText } = document
  const edges = [
    start,
    ...[...new Set(precutBoundaries.filter((position) => position > start && position < end))].sort(
      (left, right) => left - right,
    ),
    end,
  ]
  const segments: TeachingSegment[] = []
  for (let index = 0; index < edges.length - 1; index += 1) {
    if (edges[index] >= edges[index + 1]) continue
    segments.push({
      key: `seg-${segments.length + 1}`,
      index: segments.length,
      start: edges[index],
      end: edges[index + 1],
      text: fullText.slice(edges[index], edges[index + 1]),
    })
  }
  return segments
}

export function elementText(element: Pick<TeachingElement, 'start' | 'end'>, fullText: string): string {
  return fullText.slice(element.start, element.end)
}

export function elementTagText(element: Pick<TeachingElement, 'primaryTag' | 'subType'>): string {
  const primary = `${element.primaryTag} ${tagName(element.primaryTag)}`
  if (!element.subType) return primary
  return `${primary} / ${element.subType} ${subTypeName(element.subType)}`
}

interface RenderedRelation {
  expression: string
  minOrdinal: number
}

function relationExpressionMap(
  relations: TeachingRelation[],
  elements: TeachingElement[],
  normalize: boolean,
): Map<string, string> {
  const elementOrdinals = new Map(elements.map((element, index) => [element.key, index + 1]))
  const relationByKey = new Map(relations.map((relation) => [relation.key, relation]))
  const cache = new Map<string, RenderedRelation>()
  const visiting = new Set<string>()

  function renderOperand(operand: TeachingRelation['operands'][number]): RenderedRelation {
    if (operand.kind === 'element') {
      const ordinal = elementOrdinals.get(operand.key)
      if (ordinal === undefined) {
        return { expression: `?${operand.key}`, minOrdinal: Number.MAX_SAFE_INTEGER }
      }
      return { expression: `P${ordinal}`, minOrdinal: ordinal }
    }
    return renderRelation(operand.key)
  }

  function renderRelation(key: string): RenderedRelation {
    const cached = cache.get(key)
    if (cached) return cached
    if (visiting.has(key)) {
      return { expression: `⟲${key}`, minOrdinal: Number.MAX_SAFE_INTEGER }
    }
    const relation = relationByKey.get(key)
    if (!relation) {
      return { expression: `?${key}`, minOrdinal: Number.MAX_SAFE_INTEGER }
    }
    visiting.add(key)
    const operands = relation.operands.map(renderOperand)
    if (normalize && !RELATION_RULES[relation.kind].ordered) {
      operands.sort(
        (left, right) =>
          left.minOrdinal - right.minOrdinal ||
          (left.expression < right.expression ? -1 : left.expression > right.expression ? 1 : 0),
      )
    }
    const expression = `${relation.kind}(${operands.map((operand) => operand.expression).join(', ')})`
    const minOrdinal = Math.min(...operands.map((operand) => operand.minOrdinal))
    visiting.delete(key)
    const rendered = { expression, minOrdinal }
    cache.set(key, rendered)
    return rendered
  }

  for (const relation of relations) renderRelation(relation.key)
  return new Map([...cache.entries()].map(([key, rendered]) => [key, rendered.expression]))
}

/** 界面/导出表达式：保留操作数录入顺序。 */
export function buildRelationExpressions(
  relations: TeachingRelation[],
  elements: TeachingElement[],
): Map<string, string> {
  return relationExpressionMap(relations, elements, false)
}

/** 差异/判对使用的规范化表达式：J/I 操作数按渲染文本排序（递归）。 */
export function buildNormalizedRelationExpressions(
  relations: TeachingRelation[],
  elements: TeachingElement[],
): Map<string, string> {
  return relationExpressionMap(relations, elements, true)
}

export function relationOperandsText(
  relation: TeachingRelation,
  relations: TeachingRelation[],
  elements: TeachingElement[],
): string {
  const expressions = buildRelationExpressions(relations, elements)
  return expressions.get(relation.key) ?? ''
}

export function formatPercent(score: number | null | undefined): string {
  if (score === null || score === undefined) return '—'
  return `${Number((score * 100).toFixed(1))}%`
}

export function roundScore(score: number): number {
  return Math.round(score * 10000) / 10000
}

function elementSignature(element: TeachingElement): string {
  return `${element.start}|${element.end}|${element.primaryTag}|${element.subType ?? ''}`
}

/** 模板用判分（正式判分由教学后端实现，口径按 015 BR-07）。 */
export function scoreElementAnswer(reference: TeachingAnswer, student: TeachingAnswer): number {
  if (!reference.elements.length && !student.elements.length) return 1
  if (!reference.elements.length) return 0
  const referenceSignatures = new Set(reference.elements.map(elementSignature))
  const studentSignatures = new Set(student.elements.map(elementSignature))
  const intersection = reference.elements.filter((element) =>
    studentSignatures.has(elementSignature(element)),
  ).length
  const extra = student.elements.filter((element) => !referenceSignatures.has(elementSignature(element))).length
  return roundScore(intersection / (reference.elements.length + extra))
}

/** 模板用判分：规范化表达式集合 Jaccard（口径按 015 BR-07）。 */
export function scoreRelationAnswer(reference: TeachingAnswer, student: TeachingAnswer): number {
  const referenceExpressions = new Set(
    buildNormalizedRelationExpressions(reference.relations, reference.elements).values(),
  )
  const studentExpressions = new Set(
    buildNormalizedRelationExpressions(student.relations, student.elements).values(),
  )
  if (!referenceExpressions.size && !studentExpressions.size) return 1
  if (!referenceExpressions.size || !studentExpressions.size) return 0
  const intersection = [...referenceExpressions].filter((expression) => studentExpressions.has(expression)).length
  const union = referenceExpressions.size + studentExpressions.size - intersection
  return roundScore(intersection / union)
}

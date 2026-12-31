/**
 * 阶段 3 教学 UI 模板的合成演示数据（014–016）。
 *
 * 当前 014–016 的 Spec 仍为草案，真实教学契约/接口由 C 实现后再在模板内接线。
 * 本模块只负责让模板的四态、交互与布局可以在 mock 环境完整预览；
 * 所有文书、作答、统计均为合成数据，不进入正式任务/标注/裁定数据域。
 */
import {
  buildPrecutSegments,
  derivePrecutBoundaries,
  roundScore,
  scoreElementAnswer,
  scoreRelationAnswer,
  type HomeworkDetail,
  type HomeworkDraftInput,
  type HomeworkGuide,
  type HomeworkResult,
  type HomeworkStats,
  type HomeworkSummary,
  type HomeworkType,
  type TeachingAnswer,
  type TeachingDocument,
  type TeachingElement,
  type TeachingRelation,
  type TeachingRole,
  type TeachingSegment,
} from '@/domain/teaching'

const REASONING =
  '依法成立的合同，自成立时生效。当事人应当按照约定全面履行自己的义务；未按约定履行的，应当承担违约责任。本案中，原告已按约提供劳务，被告未按约支付报酬，已构成违约。原告主张的违约金明显过高，应当结合损失、过错与预期利益综合衡量。'
const PREFIX = '某劳务合同纠纷案。本院认为，'
const SUFFIX = '据此，依照法律规定，判决如下：一、被告支付报酬；二、驳回其他诉讼请求。'
const FULL_TEXT = PREFIX + REASONING + SUFFIX
const REASONING_START = PREFIX.length
const REASONING_END = REASONING_START + REASONING.length

export const TEACHING_DOCUMENT: TeachingDocument = {
  name: '某劳务合同纠纷案（合成教学文书）',
  fullText: FULL_TEXT,
  reasoningStart: REASONING_START,
  reasoningEnd: REASONING_END,
  precutBoundaries: derivePrecutBoundaries(REASONING, REASONING_START),
}

export const TEACHING_SEGMENTS: TeachingSegment[] = buildPrecutSegments(TEACHING_DOCUMENT)

export const TEACHING_GUIDES: HomeworkGuide[] = [
  { id: 'guide-v12', name: '法律论证结构标注指南', version: 'v1.2' },
  { id: 'guide-practice', name: '课堂练习标注指南', version: 'v1.0' },
]

function segmentRange(fromSegment: number, toSegment = fromSegment) {
  const first = TEACHING_SEGMENTS[fromSegment - 1]
  const last = TEACHING_SEGMENTS[toSegment - 1]
  if (!first || !last) throw new Error(`模板片段范围不存在：${fromSegment}-${toSegment}`)
  return { start: first.start, end: last.end }
}

function makeElement(
  key: string,
  fromSegment: number,
  toSegment: number,
  primaryTag: string,
  subType?: string,
): TeachingElement {
  return { key, ...segmentRange(fromSegment, toSegment), primaryTag, ...(subType ? { subType } : {}) }
}

export const ELEMENT_REFERENCE_ANSWER: TeachingAnswer = {
  elements: [
    makeElement('ref-e1', 1, 1, 'GM', 'GM-L'),
    makeElement('ref-e2', 4, 4, 'SM', 'SM'),
  ],
  relations: [],
}

/** 1 个完全一致 + 1 个多出的错误要素 → 1 ÷ (2 + 1) = 0.3333。 */
export const ELEMENT_STUDENT_ANSWER: TeachingAnswer = {
  elements: [
    makeElement('stu-e1', 1, 1, 'GM', 'GM-L'),
    makeElement('stu-extra', 2, 2, 'SF'),
  ],
  relations: [],
}

export const RELATION_ELEMENTS: TeachingElement[] = [
  makeElement('p1', 1, 1, 'GM', 'GM-L'),
  makeElement('p2', 3, 3, 'GM', 'GM-L'),
  makeElement('p3', 4, 4, 'SM', 'SM'),
]

const relation = (
  key: string,
  kind: TeachingRelation['kind'],
  operands: TeachingRelation['operands'],
): TeachingRelation => ({ key, kind, operands })

export const RELATION_REFERENCE_ANSWER: TeachingAnswer = {
  elements: RELATION_ELEMENTS,
  relations: [
    relation('ref-r1', 'S', [
      { kind: 'element', key: 'p3' },
      { kind: 'element', key: 'p2' },
    ]),
    relation('ref-r2', 'S', [
      { kind: 'element', key: 'p1' },
      { kind: 'element', key: 'p2' },
    ]),
  ],
}

export const RELATION_STUDENT_ANSWER: TeachingAnswer = {
  elements: RELATION_ELEMENTS,
  relations: [
    relation('stu-r1', 'S', [
      { kind: 'element', key: 'p3' },
      { kind: 'element', key: 'p2' },
    ]),
    relation('stu-r2', 'J', [
      { kind: 'element', key: 'p1' },
      { kind: 'element', key: 'p3' },
    ]),
  ],
}

interface MockHomeworkRecord {
  id: string
  title: string
  type: HomeworkType
  createdAt: string
  guide: HomeworkGuide
  document: TeachingDocument
  fixedElements?: TeachingElement[]
  referenceAnswer: TeachingAnswer
}

const BASE_RECORDS: MockHomeworkRecord[] = [
  {
    id: 'hw-element-1',
    title: '违约责任要素标注练习',
    type: 'element',
    createdAt: '2026-12-30 10:20',
    guide: TEACHING_GUIDES[0],
    document: TEACHING_DOCUMENT,
    referenceAnswer: ELEMENT_REFERENCE_ANSWER,
  },
  {
    id: 'hw-relation-1',
    title: '违约责任关系标注练习',
    type: 'relation',
    createdAt: '2026-12-30 10:25',
    guide: TEACHING_GUIDES[0],
    document: TEACHING_DOCUMENT,
    fixedElements: RELATION_ELEMENTS,
    referenceAnswer: RELATION_REFERENCE_ANSWER,
  },
  {
    id: 'hw-empty',
    title: '合同解释命题练习',
    type: 'element',
    createdAt: '2026-12-30 10:30',
    guide: TEACHING_GUIDES[1],
    document: TEACHING_DOCUMENT,
    referenceAnswer: ELEMENT_REFERENCE_ANSWER,
  },
]

let extraRecords: MockHomeworkRecord[] = []
let publishedSequence = 0
let scoresByHomework: Record<string, number[]> = {}
let studentResults: Map<string, HomeworkResult> = new Map()

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function nowText(): string {
  return new Date().toLocaleString('zh-CN', { hour12: false })
}

function initialResults(): Map<string, HomeworkResult> {
  return new Map([
    [
      'hw-relation-1',
      {
        homeworkId: 'hw-relation-1',
        type: 'relation',
        score: roundScore(scoreRelationAnswer(RELATION_REFERENCE_ANSWER, RELATION_STUDENT_ANSWER)),
        submittedAt: '2026-12-30 16:05',
        referenceAnswer: clone(RELATION_REFERENCE_ANSWER),
        studentAnswer: clone(RELATION_STUDENT_ANSWER),
      },
    ],
  ])
}

export function resetTeachingMocks(): void {
  extraRecords = []
  publishedSequence = 0
  scoresByHomework = {
    'hw-element-1': [0.5, 1.0],
    'hw-relation-1': [0.3333],
  }
  studentResults = initialResults()
}

resetTeachingMocks()

function allRecords(): MockHomeworkRecord[] {
  return [...BASE_RECORDS, ...extraRecords]
}

function findRecord(id: string): MockHomeworkRecord {
  const record = allRecords().find((item) => item.id === id)
  if (!record) throw new Error('作业不存在或已下线')
  return record
}

export async function loadHomeworkList(role: TeachingRole): Promise<HomeworkSummary[]> {
  await Promise.resolve()
  return allRecords().map((record) => {
    const base = {
      id: record.id,
      title: record.title,
      type: record.type,
      status: 'published' as const,
      createdAt: record.createdAt,
      guideName: record.guide.name,
      guideVersion: record.guide.version,
    }
    if (role === 'teacher') {
      return { ...base, submittedCount: scoresByHomework[record.id]?.length ?? 0 }
    }
    const result = studentResults.get(record.id)
    return { ...base, submitted: Boolean(result), score: result?.score ?? null }
  })
}

export async function loadHomeworkDetail(
  id: string,
  role: TeachingRole,
): Promise<HomeworkDetail> {
  await Promise.resolve()
  const record = findRecord(id)
  const base: HomeworkDetail = {
    id: record.id,
    title: record.title,
    type: record.type,
    status: 'published',
    createdAt: record.createdAt,
    guide: clone(record.guide),
    document: clone(record.document),
  }
  if (role === 'teacher') {
    return {
      ...base,
      ...(record.type === 'relation'
        ? { elements: clone(record.fixedElements ?? record.referenceAnswer.elements) }
        : {}),
      referenceAnswer: clone(record.referenceAnswer),
    }
  }
  return {
    ...base,
    ...(record.type === 'relation' ? { elements: clone(record.fixedElements ?? []) } : {}),
    submitted: studentResults.has(id),
  }
}

export async function loadTeachingGuides(): Promise<HomeworkGuide[]> {
  await Promise.resolve()
  return clone(TEACHING_GUIDES)
}

export async function publishHomework(input: HomeworkDraftInput): Promise<HomeworkDetail> {
  await Promise.resolve()
  const title = input.title.trim()
  if (!title) throw new Error('请填写作业名称')
  const guide = TEACHING_GUIDES.find((item) => item.id === input.guideId)
  if (!guide) throw new Error('请选择有效指南')
  if (input.type === 'element') {
    if (!input.answer.elements.length) throw new Error('请至少设置一个参考答案要素')
  } else if (!input.answer.elements.length || !input.answer.relations.length) {
    throw new Error('关系作业需要至少设置一个要素和一条参考答案关系')
  }
  publishedSequence += 1
  const record: MockHomeworkRecord = {
    id: `hw-new-${publishedSequence}`,
    title,
    type: input.type,
    createdAt: nowText(),
    guide,
    document: clone(TEACHING_DOCUMENT),
    ...(input.type === 'relation' ? { fixedElements: clone(input.answer.elements) } : {}),
    referenceAnswer: clone(input.answer),
  }
  extraRecords.push(record)
  scoresByHomework[record.id] = []
  return loadHomeworkDetail(record.id, 'teacher')
}

export async function submitHomework(
  id: string,
  answer: TeachingAnswer,
): Promise<HomeworkResult> {
  await Promise.resolve()
  const record = findRecord(id)
  if (studentResults.has(id)) throw new Error('该作业已提交，不能再次提交')
  const reference = clone(record.referenceAnswer)
  let studentAnswer: TeachingAnswer
  let score: number
  if (record.type === 'element') {
    studentAnswer = { elements: clone(answer.elements), relations: [] }
    score = scoreElementAnswer(reference, studentAnswer)
  } else {
    if (!answer.relations.length) throw new Error('请至少建立一条关系后再提交')
    const fixed = clone(record.fixedElements ?? [])
    studentAnswer = { elements: fixed, relations: clone(answer.relations) }
    score = scoreRelationAnswer(reference, studentAnswer)
  }
  const result: HomeworkResult = {
    homeworkId: id,
    type: record.type,
    score,
    submittedAt: nowText(),
    referenceAnswer: reference,
    studentAnswer,
  }
  studentResults.set(id, result)
  scoresByHomework[id] = [...(scoresByHomework[id] ?? []), score]
  return clone(result)
}

export async function loadHomeworkResult(id: string): Promise<HomeworkResult> {
  await Promise.resolve()
  const result = studentResults.get(id)
  if (!result) throw new Error('尚未提交这份作业，暂时看不到参考答案')
  return clone(result)
}

export async function loadHomeworkStats(id: string): Promise<HomeworkStats> {
  await Promise.resolve()
  const record = findRecord(id)
  const scores = scoresByHomework[id] ?? []
  const averageScore = scores.length
    ? roundScore(scores.reduce((sum, score) => sum + score, 0) / scores.length)
    : null
  return {
    homeworkId: record.id,
    title: record.title,
    type: record.type,
    submittedCount: scores.length,
    averageScore,
  }
}

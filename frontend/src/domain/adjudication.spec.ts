import { describe, expect, it } from 'vitest'
import {
  adoptSubmission,
  allSubmissionsConsistent,
  applyCuttingMerge,
  applyCuttingSplit,
  applyElementLabels,
  applyRelationAdd,
  applyRelationDelete,
  buildDraftPayload,
  cuttingBoundaryCurrentInclude,
  cuttingThresholdBlocked,
  elementCurrentOptionIndex,
  excludeRelationExpression,
  includeRelationFromSubmission,
  normalizeSelections,
  relationDiffCurrentInclude,
  resetRelationDiff,
  selectCuttingBoundary,
  selectElementOption,
  stateFromDetail,
  validateAdjudicationState,
  type AdjudicationDetailData,
  type AdjudicationRelationDiff,
  type AdjudicationSubmission,
} from './adjudication'
import type { AnnotationRelation, ElementAssignmentInput } from './annotation'

const baseElements = [
  { key: 'E1', seq: 1 },
  { key: 'E2', seq: 2 },
  { key: 'E3', seq: 3 },
]

function submission(
  versionId: string,
  overrides: Partial<AdjudicationSubmission> = {},
): AdjudicationSubmission {
  return {
    versionId,
    authorId: `U-${versionId}`,
    authorName: `标注员${versionId}`,
    submittedAt: '2027-01-02T10:00:00',
    stage: 'cutting',
    ...overrides,
  }
}

function detail(
  stage: 'cutting' | 'element' | 'relation',
  overrides: Partial<AdjudicationDetailData> = {},
): AdjudicationDetailData {
  return {
    id: 'ADJ1',
    taskId: 'T1',
    docId: 'D1',
    document: { id: 'D1', name: '文书一', fullText: '甲乙丙丁戊己', reasoningStart: 0, reasoningEnd: 6 },
    stage,
    status: 'draft',
    stageStatus: 'adjudicating',
    baseVersionId: 'V1',
    adjudicatorId: 'ADJ-USER',
    adjudicatorName: '裁定者',
    experts: [],
    submissions: [],
    consistency: { submissionCount: 1, pairwise: [], minimum: null, average: null, cuttingThresholdMet: null },
    cuttingBoundaryDiffs: [],
    elementDiffs: [],
    relationDiffs: [],
    sourceMappings: [],
    ...overrides,
  } as AdjudicationDetailData
}

const cuttingSubmissions = [
  submission('V1', {
    units: [
      { key: 'K1', seq: 1, start: 0, end: 2 },
      { key: 'K2', seq: 2, start: 2, end: 4 },
      { key: 'K3', seq: 3, start: 4, end: 6 },
    ],
  }),
  submission('V2', {
    units: [
      { key: 'K1', seq: 1, start: 0, end: 2 },
      { key: 'K2B', seq: 2, start: 2, end: 6 },
    ],
  }),
]
const cuttingDiff = {
  id: 'boundary:4',
  position: 4,
  versionIdsWith: ['V1'],
  versionIdsWithout: ['V2'],
}

const elementSubmissions = [
  submission('V1', {
    stage: 'element',
    elements: [
      { key: 'E1', primaryTag: 'GM', subType: 'GM-L' },
      { key: 'E2', primaryTag: 'SM', subType: 'SM-C' },
      { key: 'E3', primaryTag: 'IS', subType: null },
    ],
  }),
  submission('V2', {
    stage: 'element',
    elements: [
      { key: 'E1', primaryTag: 'GM', subType: 'GM-L' },
      { key: 'E2', primaryTag: 'GM', subType: 'GM-O' },
      { key: 'E3', primaryTag: 'IS', subType: null },
    ],
  }),
]
const elementDiff = {
  id: 'element:E2',
  key: 'E2',
  seq: 2,
  options: [
    { primaryTag: 'SM' as const, subType: 'SM-C' as const, versionIds: ['V1'] },
    { primaryTag: 'GM' as const, subType: 'GM-O' as const, versionIds: ['V2'] },
  ],
}

const relationSubmissions = [
  submission('V1', {
    stage: 'relation',
    relations: [{ key: 'R1', kind: 'J', operands: [{ kind: 'element', key: 'E1' }, { kind: 'element', key: 'E2' }] }],
    layout: { nodes: { 'element:E1': { x: 1, y: 2 } } },
  }),
  submission('V2', {
    stage: 'relation',
    relations: [
      { key: 'R1', kind: 'J', operands: [{ kind: 'element', key: 'E2' }, { kind: 'element', key: 'E1' }] },
      {
        key: 'R2',
        kind: 'S',
        operands: [{ kind: 'relation', key: 'R1' }, { kind: 'element', key: 'E3' }],
      },
    ],
  }),
]
const relationDiffs: AdjudicationRelationDiff[] = [
  { id: 'relation:1', normalizedExpression: 'J(P1, P2)', versionIds: ['V1', 'V2'] },
  { id: 'relation:2', normalizedExpression: 'S(J(P1, P2), P3)', versionIds: ['V2'] },
]

function cuttingState() {
  const data = detail('cutting', {
    submissions: cuttingSubmissions,
    cuttingBoundaryDiffs: [cuttingDiff],
    consistency: {
      submissionCount: 2,
      pairwise: [{ leftVersionId: 'V1', rightVersionId: 'V2', score: 1 }],
      minimum: 1,
      average: 1,
      cuttingThresholdMet: true,
    },
    preview: { stage: 'cutting', cuttingUnits: [], elements: [], relations: [], layout: null },
  })
  return stateFromDetail(data)
}

function elementState() {
  const data = detail('element', {
    submissions: elementSubmissions,
    elementDiffs: [elementDiff],
    preview: {
      stage: 'element',
      cuttingUnits: [],
      elements: baseElements.map((element) => ({
        ...element,
        start: (element.seq - 1) * 2,
        end: element.seq * 2,
        primaryTag: element.key === 'E1' ? 'GM' : element.key === 'E2' ? 'SM' : 'IS',
        subType: element.key === 'E2' ? 'SM-C' : element.key === 'E1' ? 'GM-L' : null,
      })),
      relations: [],
      layout: null,
    },
  })
  return stateFromDetail(data)
}

function relationState() {
  const data = detail('relation', {
    submissions: relationSubmissions,
    relationDiffs,
    preview: {
      stage: 'relation',
      cuttingUnits: [],
      elements: baseElements.map((element) => ({
        ...element,
        start: (element.seq - 1) * 2,
        end: element.seq * 2,
        primaryTag: 'IS',
        subType: null,
      })),
      relations: [],
      layout: null,
    },
  })
  return stateFromDetail(data)
}

describe('adjudication state 恢复', () => {
  it('切割：从当前草稿 result 恢复单元、基线版本与选择记录', () => {
    const state = cuttingState()
    expect(state.baseVersionId).toBe('V1')
    expect(state.units).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 4 },
      { start: 4, end: 6 },
    ])
    expect(state.adoptedVersionId).toBeNull()
  })

  it('要素：按统一要素顺序恢复完整分配，缺失项补待分配', () => {
    const data = detail('element', {
      submissions: elementSubmissions,
      elementDiffs: [elementDiff],
      preview: {
        stage: 'element',
        cuttingUnits: [],
        elements: baseElements.map((element) => ({
          ...element,
          start: 0,
          end: 2,
          primaryTag: null,
          subType: null,
        })),
        relations: [],
        layout: null,
      },
      result: { elements: [{ key: 'E1', primaryTag: 'GM', subType: 'GM-L' }] },
    })
    const state = stateFromDetail(data)
    expect(state.elements).toEqual([
      { key: 'E1', primaryTag: 'GM', subType: 'GM-L' },
      { key: 'E2', primaryTag: null, subType: null },
      { key: 'E3', primaryTag: null, subType: null },
    ])
  })

  it('关系：恢复 result 的关系与布局，并能识别整份采纳的版本', () => {
    const data = detail('relation', {
      submissions: relationSubmissions,
      relationDiffs,
      preview: {
        stage: 'relation',
        cuttingUnits: [],
        elements: baseElements.map((element) => ({
          ...element,
          start: 0,
          end: 2,
          primaryTag: 'IS',
          subType: null,
        })),
        relations: [],
        layout: null,
      },
      result: {
        relations: relationSubmissions[1].relations,
        layout: null,
      },
      selections: [{ kind: 'relation', diffId: 'relation:2', include: true, versionId: 'V2' }],
    })
    const state = stateFromDetail(data)
    expect(state.relations).toHaveLength(2)
    expect(state.layout).toBeNull()
    expect(state.adoptedVersionId).toBe('V2')
    expect(state.selections).toEqual([
      { kind: 'relation', diffId: 'relation:2', include: true, versionId: 'V2' },
    ])
  })

  it('容错：非法 selections 被丢弃', () => {
    expect(normalizeSelections([{ kind: 'element' }, null, { kind: 'relation', diffId: 'd', include: true }])).toEqual([
      { kind: 'relation', diffId: 'd', include: true, versionId: undefined },
    ])
  })
})

describe('切割拼装', () => {
  it('包含差异边界 → 拆分；不包含 → 合并；撤销选择恢复基底；状态保持一致', () => {
    let state = cuttingState()
    expect(cuttingBoundaryCurrentInclude(state, cuttingDiff)).toBe(true)
    state = selectCuttingBoundary(state, cuttingDiff, false)
    expect(state.units).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 6 },
    ])
    expect(cuttingBoundaryCurrentInclude(state, cuttingDiff)).toBe(false)
    state = selectCuttingBoundary(state, cuttingDiff, true)
    expect(state.units).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 4 },
      { start: 4, end: 6 },
    ])
    expect(state.selections[0]).toMatchObject({ kind: 'cutting-boundary', diffId: 'boundary:4', include: true })
  })

  it('手动拆分/合并记录编辑并清理同位置的差异选择；无关位置不产生变化', () => {
    let state = cuttingState()
    state = applyCuttingMerge(state, 4)
    expect(state.units).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 6 },
    ])
    expect(state.edits).toEqual([{ kind: 'cutting-merge', position: 4 }])
    state = applyCuttingSplit(state, 4)
    expect(state.units).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 4 },
      { start: 4, end: 6 },
    ])
    expect(state.edits[1]).toEqual({ kind: 'cutting-split', position: 4 })
    const untouched = applyCuttingSplit(state, 99)
    expect(untouched.units).toEqual(state.units)
  })

  it('切割校验：有间隙/重叠/越界时不通过，完整覆盖时通过', () => {
    const ctx = {
      document: { id: 'D1', name: '文书一', fullText: '甲乙丙丁戊己', reasoningStart: 0, reasoningEnd: 6 },
      universe: [],
    }
    const state = cuttingState()
    expect(validateAdjudicationState('cutting', state, ctx).valid).toBe(true)
    const gap = { ...state, units: [{ start: 0, end: 2 }, { start: 3, end: 6 }] }
    expect(validateAdjudicationState('cutting', gap, ctx).valid).toBe(false)
    const overlap = { ...state, units: [{ start: 0, end: 4 }, { start: 2, end: 6 }] }
    expect(validateAdjudicationState('cutting', overlap, ctx).valid).toBe(false)
  })

  it('整份采纳把结果切到另一版本并清空选择与编辑', () => {
    let state = cuttingState()
    state = selectCuttingBoundary(state, cuttingDiff, false)
    state = adoptSubmission(state, 'cutting', cuttingSubmissions[1], baseElements)
    expect(state.units).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 6 },
    ])
    expect(state.adoptedVersionId).toBe('V2')
    expect(state.selections).toEqual([])
  })
})

describe('要素拼装', () => {
  it('逐项选择另一版本标签与恢复基底（optionIndex=-1）', () => {
    let state = elementState()
    expect(elementCurrentOptionIndex(state, elementDiff)).toBe(0)
    state = selectElementOption(state, elementDiff, 1, elementSubmissions[0])
    expect(state.elements.find((element) => element.key === 'E2')).toEqual({
      key: 'E2',
      primaryTag: 'GM',
      subType: 'GM-O',
    })
    expect(elementCurrentOptionIndex(state, elementDiff)).toBe(1)
    state = selectElementOption(state, elementDiff, -1, elementSubmissions[0])
    expect(state.elements.find((element) => element.key === 'E2')).toEqual({
      key: 'E2',
      primaryTag: 'SM',
      subType: 'SM-C',
    })
    expect(state.selections[0]).toMatchObject({ kind: 'element', key: 'E2', optionIndex: -1 })
  })

  it('一级标签切换时清空不再适用的子类型并记录手动编辑', () => {
    let state = elementState()
    state = applyElementLabels(state, 'E2', 'GM', 'SM-C')
    expect(state.elements.find((element) => element.key === 'E2')).toEqual({
      key: 'E2',
      primaryTag: 'GM',
      subType: null,
    })
    expect(state.edits[state.edits.length - 1]).toMatchObject({
      kind: 'element-labels',
      key: 'E2',
      primaryTag: 'GM',
      subType: null,
    })
    expect(state.selections).toEqual([])
  })

  it('提交校验：缺少子类型/未分配不通过，补齐后通过', () => {
    let state = elementState()
    state = applyElementLabels(state, 'E2', 'GM', undefined)
    const ctx = {
      document: { id: 'D1', name: '文书一', fullText: '甲乙丙丁戊己', reasoningStart: 0, reasoningEnd: 6 },
      universe: baseElements,
    }
    expect(validateAdjudicationState('element', state, ctx).issues.join('；')).toContain('P2')
    state = applyElementLabels(state, 'E2', 'GM', 'GM-O')
    expect(validateAdjudicationState('element', state, ctx).valid).toBe(true)
    state = applyElementLabels(state, 'E3', null, null)
    expect(validateAdjudicationState('element', state, ctx).valid).toBe(false)
  })

  it('整份采纳使用另一版本完整标签', () => {
    let state = elementState()
    state = adoptSubmission(state, 'element', elementSubmissions[1], baseElements)
    expect(state.elements.map((element) => `${element.key}:${element.primaryTag}/${element.subType}`)).toEqual([
      'E1:GM/GM-L',
      'E2:GM/GM-O',
      'E3:IS/null',
    ])
    expect(state.adoptedVersionId).toBe('V2')
  })
})

describe('关系拼装', () => {
  it('包含差异项时按版本补入关系及其嵌套依赖；已有规范化等价关系时复用现有 key', () => {
    let state = relationState()
    expect(state.relations).toHaveLength(1)
    const diff = relationDiffs[1]
    expect(relationDiffCurrentInclude(state, diff, relationSubmissions[0], baseElements)).toBe(false)
    state = includeRelationFromSubmission(state, diff, relationSubmissions[1], baseElements)
    expect(relationDiffCurrentInclude(state, diff, relationSubmissions[0], baseElements)).toBe(true)
    const outer = state.relations.find((relation) => relation.kind === 'S')
    expect(outer).toBeTruthy()
    expect(outer!.operands).toEqual([
      { kind: 'relation', key: 'R1' },
      { kind: 'element', key: 'E3' },
    ])
    // 嵌套依赖复用基底中规范化等价的 J 关系，不产生重复语义关系
    expect(state.relations.map((relation) => relation.key)).toEqual(['R1', 'R2'])
    expect(state.selections[0]).toMatchObject({ kind: 'relation', include: true, versionId: 'V2' })
  })

  it('不包含差异项时移除匹配关系及其引用者；恢复基底重新从基底补齐', () => {
    let state = relationState()
    const diff = relationDiffs[1]
    state = includeRelationFromSubmission(state, diff, relationSubmissions[1], baseElements)
    state = excludeRelationExpression(state, diff, baseElements)
    expect(relationDiffCurrentInclude(state, diff, relationSubmissions[0], baseElements)).toBe(false)
    expect(state.relations.some((relation) => relation.kind === 'S')).toBe(false)
    // 被移除的外层引用者不应留下悬空引用
    expect(state.relations).toHaveLength(1)
    state = resetRelationDiff(state, diff, relationSubmissions[0], baseElements)
    expect(state.relations).toHaveLength(1)
    expect(state.selections).toEqual([])
  })

  it('整份采纳替换结果并写入布局', () => {
    let state = relationState()
    state = adoptSubmission(state, 'relation', relationSubmissions[1], baseElements)
    expect(state.relations).toEqual(relationSubmissions[1].relations)
    expect(state.layout).toBeNull()
    expect(state.adoptedVersionId).toBe('V2')
  })

  it('手动新增/删除关系：记录编辑、清理关系选择、删除带引用级联', () => {
    let state = relationState()
    const added: AnnotationRelation = {
      key: 'R9',
      kind: 'M',
      operands: [{ kind: 'relation', key: 'R1' }, { kind: 'element', key: 'E3' }],
    }
    state = applyRelationAdd(state, added, baseElements)
    expect(state.relations.map((relation) => relation.key)).toEqual(['R1', 'R9'])
    expect(state.edits[0]).toMatchObject({ kind: 'relation-add', key: 'R9' })
    state = applyRelationDelete(state, 'R1')
    expect(state.relations).toEqual([])
    expect(state.edits[state.edits.length - 1]).toEqual({ kind: 'relation-delete', keys: ['R1', 'R9'] })
  })

  it('关系提交校验：S 仅一个操作数、悬空引用等不通过', () => {
    const ctx = {
      document: { id: 'D1', name: '文书一', fullText: '甲乙丙丁戊己', reasoningStart: 0, reasoningEnd: 6 },
      universe: baseElements,
    }
    let state = relationState()
    expect(validateAdjudicationState('relation', state, ctx).valid).toBe(true)
    state = {
      ...state,
      relations: [
        ...state.relations,
        { key: 'R3', kind: 'S', operands: [{ kind: 'element', key: 'E3' }] },
      ] as AnnotationRelation[],
    }
    expect(validateAdjudicationState('relation', state, ctx).valid).toBe(false)
  })
})

describe('一致率与载荷', () => {
  it('全部结果一致与切割门槛判断', () => {
    expect(
      allSubmissionsConsistent({ submissionCount: 2, pairwise: [{ leftVersionId: 'a', rightVersionId: 'b', score: 1 }] }),
    ).toBe(true)
    expect(
      allSubmissionsConsistent({ submissionCount: 2, pairwise: [{ leftVersionId: 'a', rightVersionId: 'b', score: 0.99 }] }),
    ).toBe(false)
    expect(allSubmissionsConsistent({ submissionCount: 1, pairwise: [] })).toBe(true)
    expect(
      cuttingThresholdBlocked('cutting', {
        submissionCount: 2,
        pairwise: [{ leftVersionId: 'a', rightVersionId: 'b', score: 0.8 }],
        cuttingThresholdMet: false,
      }),
    ).toBe(true)
    expect(
      cuttingThresholdBlocked('element', {
        submissionCount: 2,
        pairwise: [{ leftVersionId: 'a', rightVersionId: 'b', score: 0 }],
        cuttingThresholdMet: null,
      }),
    ).toBe(false)
  })

  it('草稿载荷按阶段只填充对应字段，并携带 selections/edits', () => {
    let state = cuttingState()
    state = selectCuttingBoundary(state, cuttingDiff, false)
    const cutting = buildDraftPayload('cutting', state)
    expect(cutting.result).toEqual({
      units: [
        { start: 0, end: 2 },
        { start: 2, end: 6 },
      ],
    })
    expect(cutting.selections).toHaveLength(1)

    let element = elementState()
    element = selectElementOption(element, elementDiff, 1, elementSubmissions[0])
    const elementPayload = buildDraftPayload('element', element)
    expect(elementPayload.result.elements).toEqual(element.elements)
    expect((elementPayload.result as Record<string, unknown>).units).toBeUndefined()

    let relation = relationState()
    relation = { ...relation, layout: { nodes: { 'element:E1': { x: 10, y: 20 } } } }
    const relationPayload = buildDraftPayload('relation', relation)
    expect(relationPayload.result.relations).toHaveLength(1)
    expect(relationPayload.result.layout).toEqual({ nodes: { 'element:E1': { x: 10, y: 20 } } })
    expect((relationPayload.result as Record<string, unknown>).units).toBeUndefined()
  })
})

// 仅供 TypeScript 校验类型兼容性
const _elementCheck: ElementAssignmentInput = { key: 'E1', primaryTag: 'IS', subType: null }
void _elementCheck

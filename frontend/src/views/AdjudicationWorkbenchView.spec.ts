import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError } from '@/api/errors'
import {
  cancelAdjudication,
  confirmAdjudication,
  getAdjudication,
  getPendingAdjudication,
  listAdjudicationComments,
  rejectAdjudication,
  saveAdjudicationDraft,
  startAdjudication,
  transferAdjudication,
  type AdjudicationDetail,
  type AdjudicationPending,
  type AdjudicationSubmission,
} from '@/api/adjudications'
import type { StageElement } from '@/domain/annotation'
import { useSessionStore } from '@/stores/session'
import AdjudicationWorkbenchView from './AdjudicationWorkbenchView.vue'

vi.mock('@/api/adjudications', () => ({
  getPendingAdjudication: vi.fn(),
  startAdjudication: vi.fn(),
  getAdjudication: vi.fn(),
  saveAdjudicationDraft: vi.fn(),
  confirmAdjudication: vi.fn(),
  rejectAdjudication: vi.fn(),
  cancelAdjudication: vi.fn(),
  transferAdjudication: vi.fn(),
  listAdjudicationComments: vi.fn(),
}))

vi.mock('@/components/ArgumentDiagram.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      name: 'ArgumentDiagramMock',
      props: {
        elements: { type: Array, default: () => [] },
        relations: { type: Array, default: () => [] },
        layout: { type: Object, default: null },
        readonly: { type: Boolean, default: false },
        height: { type: Number, default: 400 },
        ariaLabel: { type: String, default: '' },
      },
      emits: ['update:layout'],
      setup(props, { emit, expose }) {
        expose({
          emitLayout: (layout: unknown) => emit('update:layout', layout),
        })
        return () =>
          h('div', {
            class: 'argument-diagram-mock',
            'data-relations': Array.isArray(props.relations) ? props.relations.length : 0,
            'data-readonly': String(Boolean(props.readonly)),
          })
      },
    }),
  }
})

const mockPending = vi.mocked(getPendingAdjudication)
const mockStart = vi.mocked(startAdjudication)
const mockGetDetail = vi.mocked(getAdjudication)
const mockSaveDraft = vi.mocked(saveAdjudicationDraft)
const mockConfirm = vi.mocked(confirmAdjudication)
const mockReject = vi.mocked(rejectAdjudication)
const mockCancel = vi.mocked(cancelAdjudication)
const mockTransfer = vi.mocked(transferAdjudication)
const mockComments = vi.mocked(listAdjudicationComments)

const ADJUDICATOR_ID = 'ADJ-U'
const EXPERT_ID = 'EXP-U'

const document = {
  id: 'D1',
  name: '文书一',
  fullText: '甲乙丙丁戊己',
  reasoningStart: 0,
  reasoningEnd: 6,
}

function submission(
  versionId: string,
  overrides: Partial<AdjudicationSubmission> = {},
): AdjudicationSubmission {
  return {
    versionId,
    authorId: `U-${versionId}`,
    authorName: `标注员${versionId}`,
    submittedAt: '2027-01-02T10:00:00',
    stage: 'element',
    ...overrides,
  }
}

const cuttingUnits = [
  { key: 'K1', seq: 1, start: 0, end: 2 },
  { key: 'K2', seq: 2, start: 2, end: 4 },
  { key: 'K3', seq: 3, start: 4, end: 6 },
]
const cuttingSubmissions = [
  submission('V1', { stage: 'cutting', units: cuttingUnits }),
  submission('V2', {
    stage: 'cutting',
    units: [
      { key: 'K1', seq: 1, start: 0, end: 2 },
      { key: 'K2B', seq: 2, start: 2, end: 6 },
    ],
  }),
]
const cuttingDiff = { id: 'boundary:4', position: 4, versionIdsWith: ['V1'], versionIdsWithout: ['V2'] }
const cuttingConsistency = {
  submissionCount: 2,
  pairwise: [{ leftVersionId: 'V1', rightVersionId: 'V2', score: 1 }],
  minimum: 1,
  average: 1,
  cuttingThresholdMet: true,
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
const elementConsistency = {
  submissionCount: 2,
  pairwise: [{ leftVersionId: 'V1', rightVersionId: 'V2', score: 0.2857 }],
  minimum: 0.2857,
  average: 0.2857,
  cuttingThresholdMet: null,
}

function previewElements(labels: Array<{ key: string; primaryTag: string | null; subType: string | null }>) {
  return labels.map((item, index) => ({
    key: item.key,
    seq: index + 1,
    start: index * 2,
    end: index * 2 + 2,
    primaryTag: item.primaryTag as StageElement['primaryTag'],
    subType: item.subType as StageElement['subType'],
  }))
}

const elementBaseAssignments = [
  { key: 'E1', primaryTag: 'GM' as const, subType: 'GM-L' as const },
  { key: 'E2', primaryTag: 'SM' as const, subType: 'SM-C' as const },
  { key: 'E3', primaryTag: 'IS' as const, subType: null },
]

const relationSubmissions = [
  submission('V1', {
    stage: 'relation',
    relations: [
      { key: 'R1', kind: 'J' as const, operands: [{ kind: 'element' as const, key: 'E1' }, { kind: 'element' as const, key: 'E2' }] },
    ],
  }),
  submission('V2', {
    stage: 'relation',
    relations: [
      { key: 'R1', kind: 'J' as const, operands: [{ kind: 'element' as const, key: 'E2' }, { kind: 'element' as const, key: 'E1' }] },
      {
        key: 'R2',
        kind: 'S' as const,
        operands: [
          { kind: 'relation' as const, key: 'R1' },
          { kind: 'element' as const, key: 'E3' },
        ],
      },
    ],
  }),
]
const relationDiffs = [
  { id: 'relation:1', normalizedExpression: 'J(P1, P2)', versionIds: ['V1', 'V2'] },
  { id: 'relation:2', normalizedExpression: 'S(J(P1, P2), P3)', versionIds: ['V2'] },
]

function pendingBase(overrides: Partial<AdjudicationPending>): AdjudicationPending {
  return {
    taskId: 'T1',
    docId: 'D1',
    document,
    stage: 'element',
    stageStatus: 'pending_adjudication',
    elements: [],
    activeAdjudicationId: null,
    defaultBaseVersionId: 'V1',
    submissions: [],
    consistency: {
      submissionCount: 0,
      pairwise: [],
      minimum: null,
      average: null,
      cuttingThresholdMet: null,
    },
    cuttingBoundaryDiffs: [],
    elementDiffs: [],
    relationDiffs: [],
    ...overrides,
  }
}

function detailBase(overrides: Partial<AdjudicationDetail>): AdjudicationDetail {
  return {
    id: 'ADJ1',
    taskId: 'T1',
    docId: 'D1',
    document,
    stage: 'element',
    status: 'draft',
    stageStatus: 'adjudicating',
    baseVersionId: 'V1',
    adjudicatorId: ADJUDICATOR_ID,
    adjudicatorName: '裁定者',
    experts: [],
    transferredExpertId: null,
    transferredExpertName: null,
    transferredAt: null,
    startedAt: '2027-01-02T11:00:00',
    finishedAt: null,
    confirmedAt: null,
    submissions: [],
    consistency: {
      submissionCount: 1,
      pairwise: [],
      minimum: null,
      average: null,
      cuttingThresholdMet: null,
    },
    cuttingBoundaryDiffs: [],
    elementDiffs: [],
    relationDiffs: [],
    sourceMappings: [],
    ...overrides,
  }
}

function cuttingPending(overrides: Partial<AdjudicationPending> = {}): AdjudicationPending {
  return pendingBase({
    stage: 'cutting',
    submissions: cuttingSubmissions,
    cuttingBoundaryDiffs: [cuttingDiff],
    consistency: cuttingConsistency,
    ...overrides,
  })
}

function cuttingDetail(overrides: Partial<AdjudicationDetail> = {}): AdjudicationDetail {
  return detailBase({
    stage: 'cutting',
    submissions: cuttingSubmissions,
    cuttingBoundaryDiffs: [cuttingDiff],
    consistency: cuttingConsistency,
    result: { units: [{ start: 0, end: 2 }, { start: 2, end: 4 }, { start: 4, end: 6 }] },
    preview: { stage: 'cutting', cuttingUnits, elements: [], relations: [], layout: null },
    ...overrides,
  })
}

function elementPending(overrides: Partial<AdjudicationPending> = {}): AdjudicationPending {
  return pendingBase({
    stage: 'element',
    elements: [
      { key: 'E1', seq: 1, start: 0, end: 2 },
      { key: 'E2', seq: 2, start: 2, end: 4 },
      { key: 'E3', seq: 3, start: 4, end: 6 },
    ],
    submissions: elementSubmissions,
    elementDiffs: [elementDiff],
    consistency: elementConsistency,
    ...overrides,
  })
}

function elementDetail(overrides: Partial<AdjudicationDetail> = {}): AdjudicationDetail {
  return detailBase({
    stage: 'element',
    submissions: elementSubmissions,
    elementDiffs: [elementDiff],
    consistency: elementConsistency,
    result: { elements: elementBaseAssignments },
    preview: {
      stage: 'element',
      cuttingUnits,
      elements: previewElements(elementBaseAssignments),
      relations: [],
      layout: null,
    },
    ...overrides,
  })
}

function relationPending(overrides: Partial<AdjudicationPending> = {}): AdjudicationPending {
  return pendingBase({
    stage: 'relation',
    elements: previewElements([
      { key: 'E1', primaryTag: 'GM', subType: 'GM-L' },
      { key: 'E2', primaryTag: 'SM', subType: 'SM-C' },
      { key: 'E3', primaryTag: 'IS', subType: null },
    ]),
    submissions: relationSubmissions,
    relationDiffs,
    consistency: elementConsistency,
    ...overrides,
  })
}

function relationDetail(overrides: Partial<AdjudicationDetail> = {}): AdjudicationDetail {
  return detailBase({
    stage: 'relation',
    submissions: relationSubmissions,
    relationDiffs,
    consistency: elementConsistency,
    result: { relations: relationSubmissions[0].relations, layout: null },
    preview: {
      stage: 'relation',
      cuttingUnits,
      elements: previewElements([
        { key: 'E1', primaryTag: 'GM', subType: 'GM-L' },
        { key: 'E2', primaryTag: 'SM', subType: 'SM-C' },
        { key: 'E3', primaryTag: 'IS', subType: null },
      ]),
      relations: [],
      layout: null,
    },
    ...overrides,
  })
}

let wrapper: VueWrapper | null = null
let router: Router

beforeEach(async () => {
  setActivePinia(createPinia())
  const session = useSessionStore()
  session.accessToken = 'test-token'
  session.user = {
    id: ADJUDICATOR_ID,
    username: 'adjudicator01',
    displayName: '裁定者',
    accountType: 'normal',
    permissions: [] as never,
  }
  vi.clearAllMocks()
  mockComments.mockResolvedValue({ adjudicationId: 'ADJ1', comments: [] })
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/my-tasks', name: 'my-tasks', component: { template: '<div />' } },
      {
        path: '/my-tasks/:taskId/adjudicate/:stage/:docId',
        name: 'adjudication-workbench',
        component: { template: '<div />' },
      },
    ],
  })
  await router.push('/')
  await router.isReady()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.clearAllMocks()
})

async function mountView(
  stage: 'cutting' | 'element' | 'relation' = 'element',
  userId: string = ADJUDICATOR_ID,
) {
  const session = useSessionStore()
  session.user = { ...session.user!, id: userId }
  wrapper = mount(AdjudicationWorkbenchView, {
    props: { taskId: 'T1', stage, docId: 'D1' },
    global: { plugins: [router] },
  })
  await flushPromises()
  await flushPromises()
  return wrapper
}

function relationRowTexts(view: VueWrapper): string[] {
  return view.findAll('.adj-relation-row').map((row) => row.text())
}

function selectValue(view: VueWrapper, selector: string): string {
  return (view.get(selector).element as HTMLSelectElement).value
}

describe('AdjudicationWorkbenchView（010/011 裁定工作台）', () => {
  it('待裁定阶段展示全部提交、一致率与并排对比，开始裁定后进入拼装工作台', async () => {
    mockPending.mockResolvedValue(cuttingPending())
    mockStart.mockResolvedValue(cuttingDetail())
    const view = await mountView('cutting')

    expect(view.text()).toContain('文书一')
    expect(view.text()).toContain('待裁定 · 尚未锁定')
    expect(view.text()).toContain('共 2 份提交')
    expect(view.get('[data-testid="consistency-min"]').text()).toBe('100%')
    expect(view.text()).toContain('严格超过 80%，达标')
    expect(selectValue(view, '[data-testid="compare-left"]')).toBe('V1')
    expect(selectValue(view, '[data-testid="compare-right"]')).toBe('V2')
    expect(view.text()).toContain('边界位置 4：包含 标注员V1；不含 标注员V2')
    expect(view.find('[data-testid="save-adjudication-draft"]').exists()).toBe(false)
    expect(mockStart).not.toHaveBeenCalled()

    await view.get('[data-testid="start-adjudication"]').trigger('click')
    await flushPromises()

    expect(mockStart).toHaveBeenCalledTimes(1)
    const payload = mockStart.mock.calls[0][0]
    expect(payload).toMatchObject({
      taskId: 'T1',
      docId: 'D1',
      stage: 'cutting',
      baseVersionId: 'V1',
    })
    expect(payload.requestId.length).toBeGreaterThan(0)
    expect(view.text()).toContain('拼装与编辑')
    expect(view.text()).toContain('已开始裁定')
    expect(view.find('[data-testid="save-adjudication-draft"]').exists()).toBe(true)
  })

  it('切割拼装：差异边界选择、手动拆分合并、校验提示并保存草稿载荷', async () => {
    mockPending.mockResolvedValue(
      cuttingPending({ stageStatus: 'adjudicating', activeAdjudicationId: 'ADJ1' }),
    )
    mockGetDetail.mockResolvedValue(cuttingDetail())
    mockSaveDraft.mockImplementation(async (_id, payload) =>
      cuttingDetail({
        result: payload.result,
        selections: payload.selections as never,
        edits: payload.edits as never,
      }),
    )
    const view = await mountView('cutting')

    expect(view.findAll('.adj-unit-row')).toHaveLength(3)
    const diffCard = view.get('[data-cutting-diff="4"]')
    expect(diffCard.text()).toContain('当前：包含该边界')
    expect(diffCard.text()).toContain('丁｜戊')
    await diffCard.get('[data-testid="cutting-exclude"]').trigger('click')
    expect(view.findAll('.adj-unit-row')).toHaveLength(2)
    expect(diffCard.text()).toContain('当前：不包含该边界')

    await view.get('[data-testid="split-position"]').setValue('4')
    await view.get('[data-testid="apply-split"]').trigger('click')
    expect(view.findAll('.adj-unit-row')).toHaveLength(3)
    await view.findAll('[data-testid="merge-unit"]')[0].trigger('click')
    expect(view.findAll('.adj-unit-row')).toHaveLength(2)

    await view.get('[data-testid="split-position"]').setValue('4')
    await view.get('[data-testid="apply-split"]').trigger('click')
    expect(view.text()).toContain('拆分位置必须落在某个现有单元内部')

    await view.get('[data-testid="save-adjudication-draft"]').trigger('click')
    await flushPromises()

    expect(mockSaveDraft).toHaveBeenCalledTimes(1)
    const payload = mockSaveDraft.mock.calls[0][1]
    expect(payload.result.units).toEqual([
      { start: 0, end: 4 },
      { start: 4, end: 6 },
    ])
    expect(payload.result.elements).toBeUndefined()
    expect(payload.result.relations).toBeUndefined()
    expect(payload.edits).toEqual([
      { kind: 'cutting-split', position: 4 },
      { kind: 'cutting-merge', position: 2 },
    ])
    expect(view.text()).toContain('裁定草稿已保存')
  })

  it('切割确认：一致率达标且拼装完整时保存并确认，展示冻结结果与来源映射', async () => {
    mockPending.mockResolvedValue(
      cuttingPending({ stageStatus: 'adjudicating', activeAdjudicationId: 'ADJ1' }),
    )
    const confirmed = cuttingDetail({
      status: 'confirmed',
      stageStatus: 'completed',
      finishedAt: '2027-01-02T12:00:00',
      confirmedAt: '2027-01-02T12:00:00',
      result: { units: [{ start: 0, end: 2 }, { start: 2, end: 6 }] },
      preview: {
        stage: 'cutting',
        cuttingUnits: [
          { key: 'K1', seq: 1, start: 0, end: 2 },
          { key: 'K2B', seq: 2, start: 2, end: 6 },
        ],
        elements: [],
        relations: [],
        layout: null,
      },
      sourceMappings: [
        { objectRef: 'unit:K1', sourceType: 'inherited', sourceVersionId: 'V1' },
        { objectRef: 'unit:K2B', sourceType: 'version', sourceVersionId: 'V2' },
        { objectRef: 'unit:K3', sourceType: 'adjudicator', sourceVersionId: null },
      ],
    })
    mockGetDetail.mockResolvedValueOnce(cuttingDetail()).mockResolvedValueOnce(confirmed)
    mockSaveDraft.mockResolvedValue(cuttingDetail())
    mockConfirm.mockResolvedValue({
      adjudicationId: 'ADJ1',
      adjudicationVersionId: 'ADJ1',
      status: 'confirmed',
      nextStage: 'element',
      confirmedAt: '2027-01-02T12:00:00',
    })
    const view = await mountView('cutting')

    expect(view.get('[data-testid="confirm-adjudication"]').attributes('disabled')).toBeUndefined()
    await view.get('[data-testid="confirm-adjudication"]').trigger('click')
    await flushPromises()
    await flushPromises()

    expect(mockSaveDraft).toHaveBeenCalledTimes(1)
    expect(mockConfirm).toHaveBeenCalledTimes(1)
    expect(mockConfirm.mock.calls[0][0]).toBe('ADJ1')
    expect(mockConfirm.mock.calls[0][1].length).toBeGreaterThan(0)
    expect(view.get('.stage-alert.is-success').text()).toContain('已确认采纳')
    expect(view.text()).toContain('阶段推进至要素标注')
    expect(view.text()).toContain('最终裁定结果')
    expect(view.find('[data-testid="source-mappings"]').exists()).toBe(true)
    expect(view.text()).toContain('unit:K2B')
    expect(view.text()).toContain('来源版本')
    expect(view.text()).toContain('裁定者编辑')
    expect(view.find('[data-testid="confirm-adjudication"]').exists()).toBe(false)
    expect(view.find('[data-testid="save-adjudication-draft"]').exists()).toBe(false)
  })

  it('切割一致率未严格超过 80% 时确认禁用并提示只能打回或继续修改', async () => {
    mockPending.mockResolvedValue(
      cuttingPending({ stageStatus: 'adjudicating', activeAdjudicationId: 'ADJ1' }),
    )
    mockGetDetail.mockResolvedValue(
      cuttingDetail({
        consistency: {
          submissionCount: 2,
          pairwise: [{ leftVersionId: 'V1', rightVersionId: 'V2', score: 0.8 }],
          minimum: 0.8,
          average: 0.8,
          cuttingThresholdMet: false,
        },
      }),
    )
    const view = await mountView('cutting')

    expect(view.get('[data-testid="confirm-adjudication"]').attributes('disabled')).toBeDefined()
    expect(view.text()).toContain('未严格超过 80%，不可确认')
    expect(view.text()).toContain('只能打回或继续修改')
    expect(view.get('[data-testid="open-reject"]').attributes('disabled')).toBeUndefined()
  })

  it('切割拼装存在覆盖间隙时列出校验问题并禁用确认', async () => {
    mockPending.mockResolvedValue(
      cuttingPending({ stageStatus: 'adjudicating', activeAdjudicationId: 'ADJ1' }),
    )
    mockGetDetail.mockResolvedValue(
      cuttingDetail({
        result: { units: [{ start: 0, end: 2 }, { start: 3, end: 6 }] },
      }),
    )
    const view = await mountView('cutting')

    expect(view.text()).toContain('未覆盖的原文')
    expect(view.get('[data-testid="confirm-adjudication"]').attributes('disabled')).toBeDefined()
  })

  it('要素拼装：逐项采用另一版本、手动改标签清空不适用子类型并保存草稿', async () => {
    mockPending.mockResolvedValue(
      elementPending({ stageStatus: 'adjudicating', activeAdjudicationId: 'ADJ1' }),
    )
    mockGetDetail.mockResolvedValue(elementDetail())
    mockSaveDraft.mockImplementation(async (_id, payload) =>
      elementDetail({
        result: payload.result,
        selections: payload.selections as never,
        edits: payload.edits as never,
      }),
    )
    const view = await mountView('element')

    const diffCard = view.get('[data-element-diff="E2"]')
    await diffCard.get('[data-testid="element-option"][data-option-index="1"]').trigger('click')
    expect(selectValue(view, '[data-element-primary="E2"]')).toBe('GM')
    expect(selectValue(view, '[data-element-subtype="E2"]')).toBe('GM-O')

    await view.get('[data-element-primary="E1"]').setValue('SM')
    expect(selectValue(view, '[data-element-subtype="E1"]')).toBe('')
    expect(view.text()).toContain('缺少子类型')
    await view.get('[data-element-subtype="E1"]').setValue('SM-C')
    expect(selectValue(view, '[data-element-subtype="E1"]')).toBe('SM-C')

    await view.get('[data-testid="save-adjudication-draft"]').trigger('click')
    await flushPromises()

    expect(mockSaveDraft).toHaveBeenCalledTimes(1)
    const payload = mockSaveDraft.mock.calls[0][1]
    expect(payload.result.elements).toContainEqual({ key: 'E2', primaryTag: 'GM', subType: 'GM-O' })
    expect(payload.result.elements).toContainEqual({ key: 'E1', primaryTag: 'SM', subType: 'SM-C' })
    expect(payload.result.units).toBeUndefined()
    expect(payload.selections).toContainEqual({
      kind: 'element',
      diffId: 'element:E2',
      key: 'E2',
      optionIndex: 1,
    })
    expect(payload.edits).toContainEqual({
      kind: 'element-labels',
      key: 'E1',
      primaryTag: 'SM',
      subType: null,
    })
  })

  it('要素提交校验定位到 Pn 并禁用确认，补齐后恢复可确认；未配置专家时不显示移交入口', async () => {
    mockPending.mockResolvedValue(
      elementPending({ stageStatus: 'adjudicating', activeAdjudicationId: 'ADJ1' }),
    )
    mockGetDetail.mockResolvedValue(elementDetail())
    const view = await mountView('element')

    expect(view.find('[data-testid="open-transfer"]').exists()).toBe(false)
    expect(view.get('[data-testid="confirm-adjudication"]').attributes('disabled')).toBeUndefined()

    await view.get('[data-element-primary="E3"]').setValue('')
    expect(view.text()).toContain('P3 尚未选择一级标签')
    expect(view.get('[data-testid="confirm-adjudication"]').attributes('disabled')).toBeDefined()

    await view.get('[data-element-primary="E3"]').setValue('GF')
    expect(view.text()).not.toContain('P3 尚未选择一级标签')
    expect(view.get('[data-testid="confirm-adjudication"]').attributes('disabled')).toBeUndefined()
  })

  it('关系拼装：逐项采用/移除差异关系，关系列表与表达式同步更新', async () => {
    mockPending.mockResolvedValue(
      relationPending({ stageStatus: 'adjudicating', activeAdjudicationId: 'ADJ1' }),
    )
    mockGetDetail.mockResolvedValue(relationDetail())
    const view = await mountView('relation')

    expect(relationRowTexts(view)).toHaveLength(1)
    expect(relationRowTexts(view)[0]).toContain('J(P1, P2)')
    const diff2 = view.get('[data-relation-diff="relation:2"]')
    expect(diff2.text()).toContain('当前结果不包含')
    await diff2.get('[data-testid="relation-include"]').trigger('click')
    expect(relationRowTexts(view)).toHaveLength(2)
    expect(relationRowTexts(view).join('|')).toContain('S(J(P1, P2), P3)')
    expect(diff2.text()).toContain('当前结果包含')

    await diff2.get('[data-testid="relation-exclude"]').trigger('click')
    expect(relationRowTexts(view)).toHaveLength(1)
    expect(relationRowTexts(view).join('|')).not.toContain('S(J(P1, P2), P3)')
    expect(diff2.text()).toContain('当前结果不包含')

    await diff2.get('[data-testid="relation-base"]').trigger('click')
    expect(relationRowTexts(view)).toHaveLength(1)
  })

  it('关系手动新增/删除：拦截不合法元数、按操作数顺序建立表达式、删除引用关系前确认', async () => {
    mockPending.mockResolvedValue(
      relationPending({ stageStatus: 'adjudicating', activeAdjudicationId: 'ADJ1' }),
    )
    mockSaveDraft.mockImplementation(async (_id, payload) =>
      relationDetail({
        result: payload.result,
        selections: payload.selections as never,
        edits: payload.edits as never,
      }),
    )
    mockGetDetail.mockResolvedValue(relationDetail())
    const view = await mountView('relation')
    const builder = view.get('.adj-builder')

    await builder.get('[data-testid="builder-element"][data-operand-key="E3"]').trigger('click')
    await builder.get('[data-testid="add-manual-relation"]').trigger('click')
    expect(view.text()).toContain('S 必须恰好有 2 个操作数')
    expect(relationRowTexts(view)).toHaveLength(1)

    await builder.get('[data-testid="clear-basket"]').trigger('click')
    await builder.get('[data-testid="builder-element"][data-operand-key="E2"]').trigger('click')
    await builder.get('[data-testid="builder-element"][data-operand-key="E1"]').trigger('click')
    expect(builder.text()).toContain('1. P2')
    expect(builder.text()).toContain('2. P1')
    await builder.get('[data-testid="add-manual-relation"]').trigger('click')
    expect(relationRowTexts(view)).toHaveLength(2)
    expect(relationRowTexts(view).join('|')).toContain('S(P2, P1)')

    await builder.get('[data-testid="builder-kind"][data-kind="M"]').trigger('click')
    await builder.get('[data-testid="builder-relation"][data-operand-key="R2"]').trigger('click')
    await builder.get('[data-testid="builder-element"][data-operand-key="E3"]').trigger('click')
    await builder.get('[data-testid="add-manual-relation"]').trigger('click')
    expect(relationRowTexts(view)).toHaveLength(3)
    expect(relationRowTexts(view).join('|')).toContain('M(S(P2, P1), P3)')

    await view.get('[data-remove-relation="R2"]').trigger('click')
    expect(view.text()).toContain('将同时删除 1 条引用它的关系')
    expect(view.text()).toContain('M(S(P2, P1), P3)')
    await view.get('[data-testid="cancel-manual-delete"]').trigger('click')
    expect(relationRowTexts(view)).toHaveLength(3)

    await view.get('[data-remove-relation="R2"]').trigger('click')
    await view.get('[data-testid="confirm-manual-delete"]').trigger('click')
    expect(relationRowTexts(view)).toHaveLength(1)
    expect(relationRowTexts(view)[0]).toContain('J(P1, P2)')

    await view.get('[data-testid="save-adjudication-draft"]').trigger('click')
    await flushPromises()
    const payload = mockSaveDraft.mock.calls[0][1]
    expect(payload.result.relations).toEqual(relationSubmissions[0].relations)
  })

  it('关系图示拖拽只更新布局并进入保存载荷，不改关系数据', async () => {
    mockPending.mockResolvedValue(
      relationPending({ stageStatus: 'adjudicating', activeAdjudicationId: 'ADJ1' }),
    )
    mockGetDetail.mockResolvedValue(relationDetail())
    mockSaveDraft.mockImplementation(async (_id, payload) =>
      relationDetail({
        result: payload.result,
        selections: payload.selections as never,
        edits: payload.edits as never,
      }),
    )
    const view = await mountView('relation')

    const diagram = view.findComponent({ name: 'ArgumentDiagramMock' })
    expect(diagram.exists()).toBe(true)
    expect(diagram.props('readonly')).toBe(false)
    const before = relationRowTexts(view)
    ;(diagram.vm as unknown as { emitLayout: (layout: unknown) => void }).emitLayout({
      nodes: { 'element:E1': { x: 10, y: 20 } },
    })
    await flushPromises()
    expect(relationRowTexts(view)).toEqual(before)

    await view.get('[data-testid="save-adjudication-draft"]').trigger('click')
    await flushPromises()
    const payload = mockSaveDraft.mock.calls[0][1]
    expect(payload.result.layout).toEqual({ nodes: { 'element:E1': { x: 10, y: 20 } } })
    expect(payload.result.relations).toEqual(relationSubmissions[0].relations)
  })

  it('全部打回：可添加多类批注、未添加文本时禁止确认，提交后记录为已打回且草稿作废', async () => {
    mockPending.mockResolvedValue(
      elementPending({ stageStatus: 'adjudicating', activeAdjudicationId: 'ADJ1' }),
    )
    mockGetDetail
      .mockResolvedValueOnce(elementDetail())
      .mockResolvedValueOnce(
        elementDetail({
          status: 'rejected',
          stageStatus: 'annotating',
          result: null,
          preview: null,
          selections: null,
          edits: null,
        }),
      )
    mockReject.mockResolvedValue({
      adjudicationId: 'ADJ1',
      status: 'rejected',
      stageStatus: 'annotating',
      commentIds: ['C1', 'C2'],
    })
    const view = await mountView('element')

    await view.get('[data-testid="open-reject"]').trigger('click')
    expect(selectValue(view, '[data-testid="reject-target-type"]')).toBe('version')
    expect(selectValue(view, '[data-testid="reject-target-ref"]')).toBe('V1')
    await view.get('[data-testid="reject-comment-text"]').setValue('请统一要素标签')
    await view.get('[data-testid="add-reject-comment"]').trigger('click')
    expect(view.text()).toContain('已添加 1 条批注')

    await view.get('[data-testid="reject-target-type"]').setValue('element')
    await view.get('[data-testid="reject-target-ref"]').setValue('E2')
    await view.get('[data-testid="reject-comment-text"]').setValue('P2 应为 GM-O')
    await view.get('[data-testid="add-reject-comment"]').trigger('click')
    expect(view.text()).toContain('已添加 2 条批注')
    expect(view.text()).toContain('P2 应为 GM-O')

    await view.get('[data-testid="reject-comment-text"]').setValue('尚未添加的批注')
    expect(view.get('[data-testid="confirm-reject"]').attributes('disabled')).toBeDefined()
    await view.get('[data-testid="reject-comment-text"]').setValue('')
    expect(view.get('[data-testid="confirm-reject"]').attributes('disabled')).toBeUndefined()

    await view.get('[data-testid="confirm-reject"]').trigger('click')
    await flushPromises()
    await flushPromises()

    expect(mockReject).toHaveBeenCalledWith(
      'ADJ1',
      [
        { targetType: 'version', targetRef: 'V1', text: '请统一要素标签' },
        { targetType: 'element', targetRef: 'E2', text: 'P2 应为 GM-O' },
      ],
      'test-token',
    )
    expect(view.text()).toContain('已全部打回')
    expect(view.text()).toContain('本次裁定已全部打回')
    expect(view.find('[data-testid="save-adjudication-draft"]').exists()).toBe(false)
    expect(view.find('[data-testid="confirm-adjudication"]').exists()).toBe(false)
  })

  it('无批注也可以直接全部打回（发送空批注列表）', async () => {
    mockPending.mockResolvedValue(
      elementPending({ stageStatus: 'adjudicating', activeAdjudicationId: 'ADJ1' }),
    )
    mockGetDetail
      .mockResolvedValueOnce(elementDetail())
      .mockResolvedValueOnce(
        elementDetail({ status: 'rejected', stageStatus: 'annotating', result: null, preview: null }),
      )
    mockReject.mockResolvedValue({
      adjudicationId: 'ADJ1',
      status: 'rejected',
      stageStatus: 'annotating',
      commentIds: [],
    })
    const view = await mountView('element')

    await view.get('[data-testid="open-reject"]').trigger('click')
    expect(view.get('[data-testid="confirm-reject"]').attributes('disabled')).toBeUndefined()
    await view.get('[data-testid="confirm-reject"]').trigger('click')
    await flushPromises()
    await flushPromises()
    expect(mockReject).toHaveBeenCalledWith('ADJ1', [], 'test-token')
    expect(view.text()).toContain('本次裁定已全部打回')
  })

  it('取消裁定：确认后调用取消接口，状态变为已取消且不产生批注', async () => {
    mockPending.mockResolvedValue(
      elementPending({ stageStatus: 'adjudicating', activeAdjudicationId: 'ADJ1' }),
    )
    mockGetDetail
      .mockResolvedValueOnce(elementDetail())
      .mockResolvedValueOnce(
        elementDetail({
          status: 'cancelled',
          stageStatus: 'annotating',
          result: null,
          preview: null,
          selections: null,
          edits: null,
        }),
      )
    mockCancel.mockResolvedValue({
      adjudicationId: 'ADJ1',
      status: 'cancelled',
      stageStatus: 'annotating',
      commentIds: [],
    })
    const view = await mountView('element')

    await view.get('[data-testid="open-cancel"]').trigger('click')
    expect(view.text()).toContain('取消不等同于打回')
    await view.get('[data-testid="confirm-cancel"]').trigger('click')
    await flushPromises()
    await flushPromises()

    expect(mockCancel).toHaveBeenCalledWith('ADJ1', 'test-token')
    expect(view.text()).toContain('已取消本次裁定')
    expect(view.text()).toContain('本次裁定已取消')
    expect(mockReject).not.toHaveBeenCalled()
    expect(view.find('[data-testid="confirm-adjudication"]').exists()).toBe(false)
  })

  it('任务配置专家时可移交；移交后原裁定者只读且不再显示移交入口', async () => {
    const experts = [{ id: EXPERT_ID, name: '专家甲' }]
    mockPending.mockResolvedValue(
      elementPending({ stageStatus: 'adjudicating', activeAdjudicationId: 'ADJ1' }),
    )
    mockGetDetail
      .mockResolvedValueOnce(elementDetail({ experts }))
      .mockResolvedValueOnce(
        elementDetail({
          experts,
          transferredExpertId: EXPERT_ID,
          transferredExpertName: '专家甲',
          transferredAt: '2027-01-02T12:05:00',
        }),
      )
    mockTransfer.mockResolvedValue({
      adjudicationId: 'ADJ1',
      status: 'draft',
      stageStatus: 'adjudicating',
      transferredExpertId: EXPERT_ID,
      transferredAt: '2027-01-02T12:05:00',
      commentIds: [],
    })
    const view = await mountView('element')

    expect(view.find('[data-testid="open-transfer"]').exists()).toBe(true)
    await view.get('[data-testid="open-transfer"]').trigger('click')
    expect(selectValue(view, '[data-testid="transfer-expert"]')).toBe(EXPERT_ID)
    await view.get('[data-testid="confirm-transfer"]').trigger('click')
    await flushPromises()
    await flushPromises()

    expect(mockTransfer).toHaveBeenCalledWith('ADJ1', EXPERT_ID, 'test-token')
    expect(view.text()).toContain('已移交给专家 专家甲')
    expect(view.text()).toContain('仅该专家可继续操作')
    expect(view.find('[data-testid="open-transfer"]').exists()).toBe(false)
    expect(view.get('[data-testid="save-adjudication-draft"]').attributes('disabled')).toBeDefined()
    expect(view.get('[data-testid="confirm-adjudication"]').attributes('disabled')).toBeDefined()
  })

  it('移交后专家可编辑并确认，专家不显示移交入口', async () => {
    mockPending.mockResolvedValue(
      elementPending({ stageStatus: 'adjudicating', activeAdjudicationId: 'ADJ1' }),
    )
    mockGetDetail.mockResolvedValue(
      elementDetail({
        experts: [{ id: EXPERT_ID, name: '专家甲' }],
        transferredExpertId: EXPERT_ID,
        transferredExpertName: '专家甲',
        transferredAt: '2027-01-02T12:05:00',
      }),
    )
    const view = await mountView('element', EXPERT_ID)

    expect(view.text()).toContain('你已获得本阶段裁定权')
    expect(view.find('[data-testid="open-transfer"]').exists()).toBe(false)
    expect(view.get('[data-testid="confirm-adjudication"]').attributes('disabled')).toBeUndefined()
    expect(view.get('[data-testid="save-adjudication-draft"]').attributes('disabled')).toBeDefined()
    await view.get('[data-element-primary="E3"]').setValue('GF')
    expect(view.get('[data-testid="save-adjudication-draft"]').attributes('disabled')).toBeUndefined()
  })

  it('加载失败显示错误并可重试成功', async () => {
    mockPending
      .mockRejectedValueOnce(new ApiRequestError(403, 'FORBIDDEN', '仅裁定者可访问'))
      .mockResolvedValueOnce(elementPending())
    const view = await mountView('element')

    expect(view.text()).toContain('裁定工作台加载失败')
    expect(view.text()).toContain('当前账号没有查看或操作本阶段裁定的权限')
    const retry = view.findAll('button').find((button) => button.text().includes('重新加载'))
    expect(retry).toBeTruthy()
    await retry!.trigger('click')
    await flushPromises()
    await flushPromises()
    expect(view.text()).toContain('开始裁定')
    expect(view.text()).toContain('文书一')
  })

  it('确认时服务端拒绝（一致率不达标）展示可理解错误且不误报成功', async () => {
    mockPending.mockResolvedValue(
      cuttingPending({ stageStatus: 'adjudicating', activeAdjudicationId: 'ADJ1' }),
    )
    mockGetDetail.mockResolvedValue(cuttingDetail())
    mockSaveDraft.mockResolvedValue(cuttingDetail())
    mockConfirm.mockRejectedValueOnce(
      new ApiRequestError(
        422,
        'CONSISTENCY_NOT_QUALIFIED',
        '切割阶段最低两两一致率必须严格超过 0.80',
      ),
    )
    const view = await mountView('cutting')

    await view.get('[data-testid="confirm-adjudication"]').trigger('click')
    await flushPromises()
    await flushPromises()

    expect(view.get('.stage-alert.is-error').text()).toContain('严格超过 0.80')
    expect(view.text()).not.toContain('已确认采纳')
    expect(view.find('[data-testid="confirm-adjudication"]').exists()).toBe(true)
  })
})

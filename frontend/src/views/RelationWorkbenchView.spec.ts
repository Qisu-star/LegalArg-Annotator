import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RelationWorkbenchView from './RelationWorkbenchView.vue'
import { ApiRequestError } from '@/api/errors'
import {
  getRelationMine,
  saveRelationDraft,
  submitRelation,
  type RelationMineResponse,
} from '@/api/annotations'
import type { AnnotationRelation, RelationOperand, StageElement } from '@/domain/annotation'
import { useSessionStore } from '@/stores/session'

vi.mock('@/api/annotations', () => ({
  getRelationMine: vi.fn(),
  saveRelationDraft: vi.fn(),
  submitRelation: vi.fn(),
}))

// 用 stub 替换真实图示组件：不加载 AntV X6，只观察 props 并通过 expose 触发 update:layout。
vi.mock('@/components/ArgumentDiagram.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      name: 'ArgumentDiagram',
      props: {
        elements: { type: Array, default: () => [] },
        relations: { type: Array, default: () => [] },
        layout: { type: Object, default: null },
        readonly: { type: Boolean, default: false },
        height: { type: Number, default: 0 },
        ariaLabel: { type: String, default: '' },
      },
      emits: ['update:layout'],
      setup(props, { emit, expose }) {
        expose({ emitLayout: (next: unknown) => emit('update:layout', next) })
        return () =>
          h('div', {
            class: 'diagram-stub',
            'aria-label': props.ariaLabel,
            'data-readonly': props.readonly ? 'true' : 'false',
            'data-height': String(props.height),
          })
      },
    }),
  }
})

const mockMine = vi.mocked(getRelationMine)
const mockSaveDraft = vi.mocked(saveRelationDraft)
const mockSubmit = vi.mocked(submitRelation)

const taskId = '01J0000000000000000000000001'
const docId = '01J0000000000000000000000002'

const prefix = '【文书首部】'
const pieceTexts = ['甲说。', '乙说。', '丙说。', '丁说。', '戊说。', '己说。', '庚说。', '辛说。']
const suffix = '【文书尾部】'
const fullText = prefix + pieceTexts.join('') + suffix
const reasoningStart = prefix.length
const reasoningEnd = reasoningStart + pieceTexts.join('').length
const elementStart = (seq: number) =>
  reasoningStart + pieceTexts.slice(0, seq - 1).reduce((total, text) => total + text.length, 0)

type DraftView = NonNullable<RelationMineResponse['draft']>
type VersionView = NonNullable<RelationMineResponse['currentVersion']>

function stageElements(): StageElement[] {
  return [
    { key: 'e1', seq: 1, start: elementStart(1), end: elementStart(2), primaryTag: 'SF', subType: null },
    { key: 'e2', seq: 2, start: elementStart(2), end: elementStart(3), primaryTag: 'GM', subType: 'GM-L' },
    { key: 'e3', seq: 3, start: elementStart(3), end: elementStart(4), primaryTag: 'IS', subType: null },
    { key: 'e4', seq: 4, start: elementStart(4), end: elementStart(5), primaryTag: 'SF', subType: null },
    { key: 'e5', seq: 5, start: elementStart(5), end: elementStart(6), primaryTag: 'GM', subType: 'GM-I' },
    { key: 'e6', seq: 6, start: elementStart(6), end: elementStart(7), primaryTag: 'SF', subType: null },
    { key: 'e7', seq: 7, start: elementStart(7), end: elementStart(8), primaryTag: 'SS', subType: null },
    { key: 'e8', seq: 8, start: elementStart(8), end: elementStart(9), primaryTag: 'SF', subType: null },
  ]
}

function el(key: string): RelationOperand {
  return { kind: 'element', key }
}

function rel(key: string): RelationOperand {
  return { kind: 'relation', key }
}

function draftView(
  relations: AnnotationRelation[],
  layout: DiagramLayoutInput = null,
  updatedAt = '2027-01-01T09:00:00',
): DraftView {
  return { relations, layout, updatedAt }
}

function versionView(
  relations: AnnotationRelation[],
  layout: DiagramLayoutInput = null,
  submittedAt = '2027-01-01T10:00:00',
): VersionView {
  return { id: 'version-1', submittedAt, relations, layout }
}

type DiagramLayoutInput = { [key: string]: unknown } | null

const J45: AnnotationRelation = { key: 'R1', kind: 'J', operands: [el('e4'), el('e5')] }
const M_J45_P2: AnnotationRelation = {
  key: 'R2',
  kind: 'M',
  operands: [rel('R1'), el('e2')],
}
const S12: AnnotationRelation = { key: 'R3', kind: 'S', operands: [el('e1'), el('e2')] }

function mineResponse(overrides: Partial<RelationMineResponse> = {}): RelationMineResponse {
  return {
    taskId,
    docId,
    stage: 'relation',
    stageStatus: 'annotating',
    locked: false,
    writable: true,
    document: {
      id: docId,
      name: '测试关系标注文书',
      fullText,
      reasoningStart,
      reasoningEnd,
    },
    elements: stageElements(),
    draft: null,
    currentVersion: null,
    ...overrides,
  }
}

let pinia: Pinia
let router: Router
let wrapper: VueWrapper | null = null

async function mountWorkbench() {
  wrapper?.unmount()
  wrapper = null
  pinia = createPinia()
  setActivePinia(pinia)
  const session = useSessionStore()
  session.accessToken = 'test-token'
  session.user = {
    id: 'U1',
    username: 'annotator_a',
    displayName: null,
    accountType: 'normal',
    permissions: [],
  }
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/my-tasks', name: 'my-tasks', component: { template: '<div />' } },
      {
        path: '/my-tasks/:taskId/relation/:docId',
        name: 'relation-workbench',
        component: RelationWorkbenchView,
        props: true,
      },
    ],
  })
  await router.push(`/my-tasks/${taskId}/relation/${docId}`)
  await router.isReady()
  wrapper = mount(RelationWorkbenchView, {
    props: { taskId, docId },
    global: { plugins: [pinia, router] },
  })
  await flushPromises()
  return wrapper
}

function buttonByText(w: VueWrapper, text: string) {
  const button = w.findAll('button').find((candidate) => candidate.text().includes(text))
  if (!button) throw new Error(`button not found: ${text}`)
  return button
}

function diagramStub() {
  const stub = wrapper?.findComponent({ name: 'ArgumentDiagram' })
  if (!stub || !stub.exists()) throw new Error('ArgumentDiagram stub not found')
  return stub
}

async function emitLayout(next: unknown) {
  const stub = diagramStub()
  const vm = stub.vm as unknown as { emitLayout: (layout: unknown) => void }
  vm.emitLayout(next)
  await nextTick()
}

function basketKeys(w: VueWrapper): string[] {
  return w.findAll('[data-basket-operand]').map((node) => node.attributes('data-basket-key') ?? '')
}

function expressionList(w: VueWrapper): string[] {
  return w.findAll('[data-relation-operand]').map((node) => node.text().trim())
}

function elementOperandKeys(w: VueWrapper): string[] {
  return w.findAll('[data-element-operand]').map((node) => node.attributes('data-element-operand') ?? '')
}

beforeEach(() => {
  vi.clearAllMocks()
  mockSaveDraft.mockResolvedValue({
    relations: [],
    layout: null,
    updatedAt: '2027-01-02T10:00:00',
  })
  mockSubmit.mockResolvedValue({
    versionId: '01J0000000000000000000000010',
    stageStatus: 'pending_adjudication',
    submittedAt: '2027-01-02T12:00:00',
  })
})

afterEach(() => {
  vi.useRealTimers()
  wrapper?.unmount()
  wrapper = null
})

describe('RelationWorkbenchView（009 关系工作台）', () => {
  it('加载中显示加载指示，不提前展示工作台或编辑区', async () => {
    mockMine.mockReturnValue(new Promise<RelationMineResponse>(() => {}))
    const w = await mountWorkbench()

    expect(w.text()).toContain('正在载入统一要素与关系')
    expect(w.text()).not.toContain('关系工作台加载失败')
    expect(w.find('[data-element-operand]').exists()).toBe(false)
    expect(w.find('[data-testid="add-relation"]').exists()).toBe(false)
    expect(w.find('.diagram-stub').exists()).toBe(false)
  })

  it('加载失败显示错误与重试，重试成功后进入工作台', async () => {
    mockMine
      .mockRejectedValueOnce(new ApiRequestError(500, 'INTERNAL_ERROR', '服务暂时不可用'))
      .mockResolvedValueOnce(mineResponse())
    const w = await mountWorkbench()

    expect(w.text()).toContain('关系工作台加载失败')
    expect(w.text()).toContain('服务暂时不可用')
    expect(w.find('[data-testid="submit-relation"]').exists()).toBe(false)
    expect(w.find('[data-element-operand]').exists()).toBe(false)

    await buttonByText(w, '重新加载').trigger('click')
    await flushPromises()

    expect(mockMine).toHaveBeenCalledTimes(2)
    expect(w.text()).not.toContain('关系工作台加载失败')
    expect(w.find('[data-testid="add-relation"]').exists()).toBe(true)
    expect(elementOperandKeys(w)).toEqual(['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8'])
  })

  it('未登录、非本任务标注员、文书不存在与阶段不匹配分别显示可理解提示', async () => {
    mockMine.mockRejectedValueOnce(new ApiRequestError(401, 'UNAUTHORIZED', '未认证'))
    const unauthorized = await mountWorkbench()
    expect(unauthorized.text()).toContain('登录已失效，请重新登录。')
    expect(unauthorized.find('[data-testid="add-relation"]').exists()).toBe(false)

    mockMine.mockRejectedValueOnce(new ApiRequestError(403, 'FORBIDDEN', '无权限'))
    const forbidden = await mountWorkbench()
    expect(forbidden.text()).toContain('当前账号不是本任务的标注员，无法访问这份工作台。')
    expect(forbidden.find('[data-testid="save-relation-draft"]').exists()).toBe(false)

    mockMine.mockRejectedValueOnce(new ApiRequestError(404, 'NOT_FOUND', '不存在'))
    const missing = await mountWorkbench()
    expect(missing.text()).toContain('任务或文书不存在。')

    mockMine.mockRejectedValueOnce(new ApiRequestError(409, 'STAGE_MISMATCH', 'stage mismatch'))
    const mismatch = await mountWorkbench()
    expect(mismatch.text()).toContain('当前文书尚未进入关系阶段，或统一要素版本尚未确认。')
    expect(mismatch.find('[data-element-operand]').exists()).toBe(false)
  })

  it('无统一要素时显示明确空态与原因，不显示编辑区', async () => {
    mockMine.mockResolvedValue(mineResponse({ elements: [] }))
    const w = await mountWorkbench()

    expect(w.text()).toContain('暂无可建立关系的统一要素')
    expect(w.text()).toContain('尚未形成已确认的统一要素版本')
    expect(w.find('[data-element-operand]').exists()).toBe(false)
    expect(w.find('[data-testid="add-relation"]').exists()).toBe(false)
    expect(w.find('[data-testid="save-relation-draft"]').exists()).toBe(false)
    expect(w.find('[data-testid="submit-relation"]').exists()).toBe(false)
    expect(w.find('.diagram-stub').exists()).toBe(false)
    expect(w.text()).not.toContain('关系工作台加载失败')
  })

  it('就绪后要素与标签只读展示，不提供改标签/边界控件，图示 props 正确透传', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    expect(elementOperandKeys(w)).toEqual(['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8'])
    const first = w.get('[data-element-operand="e1"]')
    expect(first.text()).toContain('P1')
    expect(first.text()).toContain('甲说。')
    expect(first.text()).toContain('SF 个别事实判断')
    expect(first.text()).toContain('要素只读')
    expect(first.attributes('aria-pressed')).toBe('false')
    expect(w.get('[data-element-operand="e2"]').text()).toContain('GM 一般规范判断 / GM-L 法律条文')
    expect(w.get('[data-element-operand="e6"]').text()).toContain('SF 个别事实判断')

    // 关系阶段不得出现修改要素标签、边界或增删要素的控件。
    expect(w.find('[data-tag]').exists()).toBe(false)
    expect(w.find('[data-subtype]').exists()).toBe(false)
    expect(w.find('[data-testid="clear-element-tag"]').exists()).toBe(false)
    expect(w.find('[data-testid="element-tag-picker"]').exists()).toBe(false)
    expect(w.findAll('input, textarea, select')).toHaveLength(0)
    const buttonTexts = w.findAll('button').map((button) => button.text())
    expect(buttonTexts.some((text) => text.includes('添加要素') || text.includes('删除要素'))).toBe(false)
    expect(buttonTexts.some((text) => text.includes('清空标签'))).toBe(false)

    expect(w.get('[data-testid="relation-empty"]').text()).toContain('还没有建立关系')
    expect(w.find('[data-relation-operand]').exists()).toBe(false)
    expect(w.get('.aw-validation [role="status"]').text()).toContain('全部关系结构合法，可提交')

    const diagram = diagramStub()
    expect(diagram.props('elements')).toEqual([
      { key: 'e1', seq: 1 },
      { key: 'e2', seq: 2 },
      { key: 'e3', seq: 3 },
      { key: 'e4', seq: 4 },
      { key: 'e5', seq: 5 },
      { key: 'e6', seq: 6 },
      { key: 'e7', seq: 7 },
      { key: 'e8', seq: 8 },
    ])
    expect(diagram.props('relations')).toEqual([])
    expect(diagram.props('layout')).toBeNull()
    expect(diagram.props('readonly')).toBe(false)
    expect(diagram.props('height')).toBe(360)
    expect(diagram.props('ariaLabel')).toBe('关系结构图示')
  })

  it('按操作数篮顺序建立 S(P1, P2) 与反向 S(P2, P1)，不自动反向或重排', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    expect(w.get('.aw-rule-hint').text()).toBe('S 支持：恰好 2 个操作数，顺序即方向')
    expect(w.get('[data-testid="add-relation"]').attributes('disabled')).toBeUndefined()

    await w.get('[data-element-operand="e1"]').trigger('click')
    await w.get('[data-element-operand="e2"]').trigger('click')
    expect(basketKeys(w)).toEqual(['e1', 'e2'])
    expect(w.get('[data-element-operand="e1"]').attributes('aria-pressed')).toBe('true')
    expect(w.get('[data-element-operand="e2"]').attributes('aria-pressed')).toBe('true')

    await w.get('[data-testid="add-relation"]').trigger('click')
    expect(expressionList(w)).toEqual(['S(P1, P2)'])
    expect(w.get('[data-relation-item="R1"]').text()).toContain('S 支持')
    expect(w.get('[data-relation-item="R1"]').text()).toContain('操作数：P1、P2')
    expect(w.get('[data-relation-item="R1"]').text()).toContain('标识 R1')
    expect(basketKeys(w)).toEqual([])
    expect(w.get('[data-element-operand="e1"]').attributes('aria-pressed')).toBe('false')
    expect(w.get('[data-element-operand="e2"]').attributes('aria-pressed')).toBe('false')
    expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeUndefined()
    expect(w.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeUndefined()
    expect(w.text()).toContain('有未保存的修改，将在停止编辑约 5 秒后自动保存')

    await w.get('[data-element-operand="e2"]').trigger('click')
    await w.get('[data-element-operand="e1"]').trigger('click')
    expect(basketKeys(w)).toEqual(['e2', 'e1'])
    await w.get('[data-testid="add-relation"]').trigger('click')
    expect(expressionList(w)).toEqual(['S(P1, P2)', 'S(P2, P1)'])
    expect(w.get('[data-relation-item="R2"]').text()).toContain('S(P2, P1)')

    // 篮内单项移除后仍保持其余操作数顺序
    await w.get('[data-element-operand="e3"]').trigger('click')
    await w.get('[data-element-operand="e4"]').trigger('click')
    await w.get('[data-element-operand="e5"]').trigger('click')
    expect(basketKeys(w)).toEqual(['e3', 'e4', 'e5'])
    const removeButtons = w.findAll('[data-basket-operand] button')
    await removeButtons[1].trigger('click')
    expect(basketKeys(w)).toEqual(['e3', 'e5'])

    await w.get('[data-testid="save-relation-draft"]').trigger('click')
    await flushPromises()
    expect(mockSaveDraft).toHaveBeenCalledTimes(1)
    const [calledTaskId, calledDocId, token, savedRelations, savedLayout] =
      mockSaveDraft.mock.calls[0]
    expect([calledTaskId, calledDocId, token]).toEqual([taskId, docId, 'test-token'])
    expect(savedRelations).toEqual([
      { key: 'R1', kind: 'S', operands: [el('e1'), el('e2')] },
      { key: 'R2', kind: 'S', operands: [el('e2'), el('e1')] },
    ])
    expect(savedLayout).toBeNull()
  })

  it('S 操作数不足或过多、J 操作数不足被拦截：不新增关系、不标脏、不发请求并显示错误', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    // S 只放 1 个操作数
    await w.get('[data-element-operand="e1"]').trigger('click')
    await w.get('[data-testid="add-relation"]').trigger('click')
    const builderError = () => w.get('[data-testid="relation-builder-error"]')
    expect(builderError().attributes('role')).toBe('alert')
    expect(builderError().text()).toBe('S 支持 必须恰好选择 2 个操作数，当前已选 1 个。')
    expect(w.find('[data-relation-operand]').exists()).toBe(false)
    expect(basketKeys(w)).toEqual(['e1'])
    expect(w.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeDefined()

    // S 放 3 个操作数
    await w.get('[data-element-operand="e2"]').trigger('click')
    await w.get('[data-element-operand="e3"]').trigger('click')
    expect(basketKeys(w)).toEqual(['e1', 'e2', 'e3'])
    await w.get('[data-testid="add-relation"]').trigger('click')
    expect(builderError().text()).toBe('S 支持 必须恰好选择 2 个操作数，当前已选 3 个。')
    expect(w.find('[data-relation-operand]').exists()).toBe(false)
    expect(mockMine).toHaveBeenCalledTimes(1)

    // 再次点击同一要素只会移出，不会产生重复操作数
    await w.get('[data-element-operand="e1"]').trigger('click')
    expect(basketKeys(w)).toEqual(['e2', 'e3'])
    await w.get('[data-element-operand="e2"]').trigger('click')
    expect(basketKeys(w)).toEqual(['e3'])
    await w.get('[data-element-operand="e2"]').trigger('click')
    // 重新加入的操作数排在篮尾，顺序为加入顺序
    expect(basketKeys(w)).toEqual(['e3', 'e2'])
    expect(w.get('[data-element-operand="e2"]').attributes('aria-pressed')).toBe('true')
    expect(new Set(basketKeys(w)).size).toBe(basketKeys(w).length)

    // J 只放 1 个操作数
    await w.get('[data-relation-kind="J"]').trigger('click')
    expect(w.get('.aw-rule-hint').text()).toBe('J 组合：至少 2 个操作数，无方向')
    await w.get('[data-element-operand="e3"]').trigger('click')
    expect(basketKeys(w)).toEqual(['e2'])
    await w.get('[data-testid="add-relation"]').trigger('click')
    expect(builderError().text()).toBe('J 组合 至少需要选择 2 个操作数，当前已选 1 个。')
    expect(w.find('[data-relation-operand]').exists()).toBe(false)

    // 空操作数篮
    await w.get('[data-element-operand="e2"]').trigger('click')
    expect(basketKeys(w)).toEqual([])
    await w.get('[data-testid="add-relation"]').trigger('click')
    expect(builderError().text()).toContain('操作数篮为空')
    expect(w.find('[data-relation-operand]').exists()).toBe(false)

    expect(mockSaveDraft).not.toHaveBeenCalled()
    expect(mockSubmit).not.toHaveBeenCalled()
    expect(w.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeDefined()
  })

  it('J 允许 3 个操作数并生成多操作数表达式', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    await w.get('[data-relation-kind="J"]').trigger('click')
    await w.get('[data-element-operand="e1"]').trigger('click')
    await w.get('[data-element-operand="e2"]').trigger('click')
    await w.get('[data-element-operand="e3"]').trigger('click')
    await w.get('[data-testid="add-relation"]').trigger('click')

    expect(expressionList(w)).toEqual(['J(P1, P2, P3)'])
    const item = w.get('[data-relation-item="R1"]')
    expect(item.text()).toContain('J 组合')
    expect(item.text()).toContain('操作数：P1、P2、P3')
    // 规范化与录入顺序一致时不重复显示“规范化”。
    expect(item.text()).not.toContain('规范化')
    expect(basketKeys(w)).toEqual([])
    expect(w.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeUndefined()
  })

  it('已建关系可作为操作数建立嵌套关系 M(J(P4, P5), P2)', async () => {
    mockMine.mockResolvedValue(mineResponse({ draft: draftView([J45]) }))
    const w = await mountWorkbench()

    expect(expressionList(w)).toEqual(['J(P4, P5)'])
    await w.get('[data-relation-operand="R1"]').trigger('click')
    expect(w.get('[data-relation-operand="R1"]').attributes('aria-pressed')).toBe('true')
    await w.get('[data-element-operand="e2"]').trigger('click')
    expect(basketKeys(w)).toEqual(['R1', 'e2'])
    expect(w.findAll('[data-basket-operand]')[0].text()).toContain('J(P4, P5)')
    expect(w.findAll('[data-basket-operand]')[1].text()).toContain('P2')

    await w.get('[data-relation-kind="M"]').trigger('click')
    expect(w.get('.aw-rule-hint').text()).toBe('M 匹配：恰好 2 个操作数，顺序即方向')
    await w.get('[data-testid="add-relation"]').trigger('click')

    expect(expressionList(w)).toEqual(['J(P4, P5)', 'M(J(P4, P5), P2)'])
    const nested = w.get('[data-relation-item="R2"]')
    expect(nested.text()).toContain('M(J(P4, P5), P2)')
    expect(nested.text()).toContain('M 匹配')
    expect(nested.text()).toContain('操作数：J(P4, P5)、P2')
    expect(basketKeys(w)).toEqual([])

    await w.get('[data-testid="save-relation-draft"]').trigger('click')
    await flushPromises()
    const savedRelations = mockSaveDraft.mock.calls[0][3]
    expect(savedRelations).toEqual([
      J45,
      { key: 'R2', kind: 'M', operands: [rel('R1'), el('e2')] },
    ])
  })

  it('关系列表同时显示原序表达式与规范化表达式（J(P8, P6) → J(P6, P8)，含嵌套）', async () => {
    const R1: AnnotationRelation = {
      key: 'R1',
      kind: 'J',
      operands: [el('e8'), el('e6')],
    }
    const R2: AnnotationRelation = {
      key: 'R2',
      kind: 'J',
      operands: [el('e6'), el('e7')],
    }
    const R3: AnnotationRelation = {
      key: 'R3',
      kind: 'M',
      operands: [rel('R1'), el('e2')],
    }
    mockMine.mockResolvedValue(mineResponse({ draft: draftView([R1, R2, R3]) }))
    const w = await mountWorkbench()

    const first = w.get('[data-relation-item="R1"]')
    expect(first.text()).toContain('J(P8, P6)')
    expect(first.text()).toContain('J 组合')
    expect(first.text()).toContain('规范化：J(P6, P8)')
    expect(first.text()).toContain('操作数：P8、P6')

    const second = w.get('[data-relation-item="R2"]')
    expect(second.text()).toContain('J(P6, P7)')
    expect(second.text()).not.toContain('规范化')

    const third = w.get('[data-relation-item="R3"]')
    expect(third.text()).toContain('M(J(P8, P6), P2)')
    expect(third.text()).toContain('规范化：M(J(P6, P8), P2)')

    // 列表展示不改变原序数据：保存草稿仍保留录入顺序。
    await w.get('[data-relation-operand="R3"]').trigger('click')
    await w.get('[data-element-operand="e3"]').trigger('click')
    await w.get('[data-relation-kind="M"]').trigger('click')
    await w.get('[data-testid="add-relation"]').trigger('click')
    expect(expressionList(w)[3]).toBe('M(M(J(P8, P6), P2), P3)')
  })

  it('删除被引用关系先显示级联提示：取消不删，确认后一并删除并可通过撤销恢复', async () => {
    mockMine.mockResolvedValue(mineResponse({ draft: draftView([J45, M_J45_P2, S12]) }))
    const w = await mountWorkbench()

    expect(expressionList(w)).toEqual(['J(P4, P5)', 'M(J(P4, P5), P2)', 'S(P1, P2)'])

    await w.get('[data-remove-relation="R1"]').trigger('click')
    const confirmArea = w.get('[data-relation-item="R1"] [role="alert"]')
    expect(confirmArea.text()).toContain(
      '删除 J(P4, P5) 将同时删除 1 条引用它的关系：M(J(P4, P5), P2)',
    )
    expect(confirmArea.text()).toContain('确认删除（共 2 条）')
    expect(expressionList(w)).toEqual(['J(P4, P5)', 'M(J(P4, P5), P2)', 'S(P1, P2)'])
    expect(mockSaveDraft).not.toHaveBeenCalled()

    await w.get('[data-testid="cancel-delete-relation"]').trigger('click')
    expect(w.find('[data-relation-item="R1"] [role="alert"]').exists()).toBe(false)
    expect(expressionList(w)).toEqual(['J(P4, P5)', 'M(J(P4, P5), P2)', 'S(P1, P2)'])
    expect(w.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeDefined()

    // 把将被级联删除的关系放进操作数篮，确认删除后应自动清出篮。
    await w.get('[data-relation-operand="R1"]').trigger('click')
    expect(basketKeys(w)).toEqual(['R1'])
    await w.get('[data-remove-relation="R1"]').trigger('click')
    await w.get('[data-testid="confirm-delete-relation"]').trigger('click')
    expect(expressionList(w)).toEqual(['S(P1, P2)'])
    expect(w.find('[data-relation-item="R1"]').exists()).toBe(false)
    expect(w.find('[data-relation-item="R2"]').exists()).toBe(false)
    expect(basketKeys(w)).toEqual([])
    expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeUndefined()
    expect(w.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeUndefined()

    await w.get('[data-testid="undo-relation"]').trigger('click')
    expect(expressionList(w)).toEqual(['J(P4, P5)', 'M(J(P4, P5), P2)', 'S(P1, P2)'])

    // 无引用关系直接删除，不出现确认区。
    await w.get('[data-remove-relation="R3"]').trigger('click')
    expect(w.find('[data-relation-item] [role="alert"]').exists()).toBe(false)
    expect(expressionList(w)).toEqual(['J(P4, P5)', 'M(J(P4, P5), P2)'])
    expect(basketKeys(w)).toEqual([])
  })

  it('撤销与重做覆盖关系新增和删除，操作数篮为临时态不进入历史', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="redo-relation"]').attributes('disabled')).toBeDefined()

    await w.get('[data-element-operand="e1"]').trigger('click')
    await w.get('[data-element-operand="e2"]').trigger('click')
    await w.get('[data-testid="add-relation"]').trigger('click')
    await w.get('[data-element-operand="e3"]').trigger('click')
    await w.get('[data-element-operand="e4"]').trigger('click')
    await w.get('[data-testid="add-relation"]').trigger('click')
    expect(expressionList(w)).toEqual(['S(P1, P2)', 'S(P3, P4)'])

    // 篮中临时操作数不随撤销消失，也不参与历史。
    await w.get('[data-element-operand="e5"]').trigger('click')
    expect(basketKeys(w)).toEqual(['e5'])

    await w.get('[data-testid="undo-relation"]').trigger('click')
    expect(expressionList(w)).toEqual(['S(P1, P2)'])
    expect(basketKeys(w)).toEqual(['e5'])
    expect(w.get('[data-testid="redo-relation"]').attributes('disabled')).toBeUndefined()

    await w.get('[data-testid="undo-relation"]').trigger('click')
    expect(expressionList(w)).toEqual([])
    expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeDefined()

    await w.get('[data-testid="redo-relation"]').trigger('click')
    expect(expressionList(w)).toEqual(['S(P1, P2)'])
    await w.get('[data-testid="redo-relation"]').trigger('click')
    expect(expressionList(w)).toEqual(['S(P1, P2)', 'S(P3, P4)'])
    expect(w.get('[data-testid="redo-relation"]').attributes('disabled')).toBeDefined()

    // 删除也可撤销
    await w.get('[data-remove-relation="R2"]').trigger('click')
    expect(expressionList(w)).toEqual(['S(P1, P2)'])
    await w.get('[data-testid="undo-relation"]').trigger('click')
    expect(expressionList(w)).toEqual(['S(P1, P2)', 'S(P3, P4)'])
  })

  it('草稿晚于当前有效版本时采用草稿的关系与布局，较早时采用版本，时间缺失时保守采用草稿', async () => {
    const draftRelations: AnnotationRelation[] = [{ key: 'R1', kind: 'S', operands: [el('e1'), el('e2')] }]
    const versionRelations: AnnotationRelation[] = [J45]
    const draftLayout = { nodes: { 'element:e1': { x: 10, y: 20 } } }
    const versionLayout = { nodes: { 'relation:R1': { x: 30, y: 40 } } }
    const version = versionView(versionRelations, versionLayout, '2027-01-01T10:00:00')

    mockMine.mockResolvedValue(
      mineResponse({
        draft: draftView(draftRelations, draftLayout, '2027-01-01T11:00:00'),
        currentVersion: version,
      }),
    )
    const newer = await mountWorkbench()
    expect(expressionList(newer)).toEqual(['S(P1, P2)'])
    expect(diagramStub().props('relations')).toEqual(draftRelations)
    expect(diagramStub().props('layout')).toEqual(draftLayout)

    mockMine.mockResolvedValue(
      mineResponse({
        draft: draftView(draftRelations, draftLayout, '2027-01-01T09:00:00'),
        currentVersion: version,
      }),
    )
    const older = await mountWorkbench()
    expect(expressionList(older)).toEqual(['J(P4, P5)'])
    expect(diagramStub().props('relations')).toEqual(versionRelations)
    expect(diagramStub().props('layout')).toEqual(versionLayout)
    expect(older.text()).toContain('当前有效版本：2027-01-01 10:00')

    mockMine.mockResolvedValue(
      mineResponse({
        draft: draftView(draftRelations, draftLayout, 'not-a-date'),
        currentVersion: version,
      }),
    )
    const missingTime = await mountWorkbench()
    expect(expressionList(missingTime)).toEqual(['S(P1, P2)'])
    expect(diagramStub().props('layout')).toEqual(draftLayout)
  })

  it('浏览器侧校验出的非法关系（元数不足、操作数重复）会列出问题并禁用提交', async () => {
    const broken: AnnotationRelation[] = [
      { key: 'R1', kind: 'S', operands: [el('e1')] },
      { key: 'R2', kind: 'J', operands: [el('e6'), el('e6')] },
    ]
    mockMine.mockResolvedValue(mineResponse({ draft: draftView(broken) }))
    const w = await mountWorkbench()

    const issues = w.get('.aw-issues')
    expect(issues.text()).toContain('关系 1（R1）：S 必须恰好有 2 个操作数')
    expect(issues.text()).toContain('关系 2（R2） 的操作数重复')
    expect(w.get('.aw-validation [role="status"]').text()).toContain('有 2 项需要修正，暂不可提交')

    const submit = w.get('[data-testid="submit-relation"]')
    expect(submit.attributes('disabled')).toBeDefined()
    expect(submit.attributes('title')).toContain('S 必须恰好有 2 个操作数')

    await submit.trigger('click')
    await flushPromises()
    expect(mockSubmit).not.toHaveBeenCalled()
    expect(w.find('[data-testid="relation-submit-error"]').exists()).toBe(false)
    expect(expressionList(w)).toEqual(['S(P1)', 'J(P6, P6)'])
  })

  it('合法提交携带 requestId、relations 与 layout，成功后更新版本并清空历史与操作数篮', async () => {
    const initialLayout = { nodes: { 'element:e4': { x: 12, y: 34 } } }
    mockMine.mockResolvedValue(mineResponse({ draft: draftView([J45], initialLayout) }))
    const w = await mountWorkbench()

    await w.get('[data-element-operand="e1"]').trigger('click')
    await w.get('[data-element-operand="e2"]').trigger('click')
    await w.get('[data-testid="add-relation"]').trigger('click')
    await w.get('[data-element-operand="e3"]').trigger('click')
    expect(basketKeys(w)).toEqual(['e3'])
    expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeUndefined()

    await w.get('[data-testid="submit-relation"]').trigger('click')
    await flushPromises()

    expect(mockSubmit).toHaveBeenCalledTimes(1)
    const [calledTaskId, calledDocId, token, requestId, submittedRelations, submittedLayout] =
      mockSubmit.mock.calls[0]
    expect([calledTaskId, calledDocId, token]).toEqual([taskId, docId, 'test-token'])
    expect(typeof requestId).toBe('string')
    expect(requestId.length).toBeGreaterThanOrEqual(8)
    expect(submittedRelations).toEqual([
      J45,
      { key: 'R2', kind: 'S', operands: [el('e1'), el('e2')] },
    ])
    expect(submittedLayout).toEqual(initialLayout)
    expect(basketKeys(w)).toEqual([])
    expect(w.find('[data-testid="relation-submit-error"]').exists()).toBe(false)
    expect(w.text()).toContain('提交成功：已生成新版本，当前状态为“待裁定 · 仍可修改提交”')
    expect(w.text()).toContain('当前有效版本：2027-01-02 12:00')
    expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="redo-relation"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeDefined()
    expect(expressionList(w)).toEqual(['J(P4, P5)', 'S(P1, P2)'])

    await w.get('[data-testid="submit-relation"]').trigger('click')
    await flushPromises()
    expect(mockSubmit).toHaveBeenCalledTimes(2)
    expect(mockSubmit.mock.calls[1][3]).not.toBe(requestId)
  })

  it('提交前清空操作数篮与待确认删除区，未确认的级联删除不会生效', async () => {
    mockMine.mockResolvedValue(mineResponse({ draft: draftView([J45, M_J45_P2]) }))
    const w = await mountWorkbench()

    await w.get('[data-remove-relation="R1"]').trigger('click')
    expect(w.find('[data-relation-item="R1"] [role="alert"]').exists()).toBe(true)
    await w.get('[data-element-operand="e3"]').trigger('click')
    expect(basketKeys(w)).toEqual(['e3'])

    await w.get('[data-testid="submit-relation"]').trigger('click')
    await flushPromises()

    expect(mockSubmit).toHaveBeenCalledTimes(1)
    const submittedRelations = mockSubmit.mock.calls[0][4]
    expect(submittedRelations).toEqual([J45, M_J45_P2])
    expect(basketKeys(w)).toEqual([])
    expect(w.find('[data-relation-item="R1"] [role="alert"]').exists()).toBe(false)
    expect(w.find('[data-testid="confirm-delete-relation"]').exists()).toBe(false)
    expect(expressionList(w)).toEqual(['J(P4, P5)', 'M(J(P4, P5), P2)'])
    expect(w.text()).toContain('提交成功')
  })

  it('提交返回 422 显示服务端信息并保留关系与历史，重试复用同一 requestId', async () => {
    mockMine.mockResolvedValue(mineResponse({ draft: draftView([J45]) }))
    const w = await mountWorkbench()

    await w.get('[data-element-operand="e1"]').trigger('click')
    await w.get('[data-element-operand="e2"]').trigger('click')
    await w.get('[data-testid="add-relation"]').trigger('click')
    mockSubmit.mockRejectedValueOnce(
      new ApiRequestError(422, 'VALIDATION_FAILED', '关系校验失败：请检查关系结构与引用完整性'),
    )

    await w.get('[data-testid="submit-relation"]').trigger('click')
    await flushPromises()

    expect(mockSubmit).toHaveBeenCalledTimes(1)
    const firstRequestId = mockSubmit.mock.calls[0][3]
    expect(w.get('[data-testid="relation-submit-error"]').attributes('role')).toBe('alert')
    expect(w.get('[data-testid="relation-submit-error"]').text()).toContain(
      '关系校验失败：请检查关系结构与引用完整性',
    )
    expect(expressionList(w)).toEqual(['J(P4, P5)', 'S(P1, P2)'])
    expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeUndefined()
    expect(w.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeUndefined()
    expect(diagramStub().props('relations')).toEqual([
      J45,
      { key: 'R2', kind: 'S', operands: [el('e1'), el('e2')] },
    ])

    await w.get('[data-testid="submit-relation"]').trigger('click')
    await flushPromises()
    expect(mockSubmit).toHaveBeenCalledTimes(2)
    expect(mockSubmit.mock.calls[1][3]).toBe(firstRequestId)
    expect(w.text()).toContain('提交成功')
    expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeDefined()
  })

  it('提交失败后修改内容会清除待重试的 requestId，下一次提交使用新值', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    await w.get('[data-element-operand="e1"]').trigger('click')
    await w.get('[data-element-operand="e2"]').trigger('click')
    await w.get('[data-testid="add-relation"]').trigger('click')
    mockSubmit.mockRejectedValueOnce(new ApiRequestError(500, 'INTERNAL_ERROR', '服务暂时不可用'))

    await w.get('[data-testid="submit-relation"]').trigger('click')
    await flushPromises()
    expect(mockSubmit).toHaveBeenCalledTimes(1)
    const firstRequestId = mockSubmit.mock.calls[0][3]
    expect(w.get('[data-testid="relation-submit-error"]').text()).toContain('服务暂时不可用')
    expect(expressionList(w)).toEqual(['S(P1, P2)'])

    await w.get('[data-element-operand="e3"]').trigger('click')
    await w.get('[data-element-operand="e4"]').trigger('click')
    await w.get('[data-testid="add-relation"]').trigger('click')
    await w.get('[data-testid="submit-relation"]').trigger('click')
    await flushPromises()

    expect(mockSubmit).toHaveBeenCalledTimes(2)
    expect(mockSubmit.mock.calls[1][3]).not.toBe(firstRequestId)
    expect(w.text()).toContain('提交成功')
  })

  it('提交返回 409 STAGE_LOCKED 后进入只读并禁用全部写操作', async () => {
    mockMine.mockResolvedValue(mineResponse({ draft: draftView([J45]) }))
    const w = await mountWorkbench()

    mockSubmit.mockRejectedValueOnce(new ApiRequestError(409, 'STAGE_LOCKED', '当前阶段已锁定'))
    await w.get('[data-testid="submit-relation"]').trigger('click')
    await flushPromises()

    expect(w.text()).toContain('当前阶段正在裁定，标注已锁定；页面只读，保存和提交已禁用。')
    expect(w.get('[data-testid="relation-submit-error"]').text()).toContain(
      '当前阶段已进入裁定并锁定，标注内容只读。',
    )
    for (const testId of [
      'save-relation-draft',
      'submit-relation',
      'undo-relation',
      'redo-relation',
    ]) {
      expect(w.get(`[data-testid="${testId}"]`).attributes('disabled')).toBeDefined()
    }
    expect(w.get('[data-testid="add-relation"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-element-operand="e1"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-relation-operand="R1"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-remove-relation="R1"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-relation-kind="J"]').attributes('disabled')).toBeDefined()
    expect(diagramStub().props('readonly')).toBe(true)
    expect(expressionList(w)).toEqual(['J(P4, P5)'])

    await w.get('[data-element-operand="e1"]').trigger('click')
    await w.get('[data-relation-operand="R1"]').trigger('click')
    expect(basketKeys(w)).toEqual([])
  })

  it('提交返回 409 STAGE_MISMATCH 时提示重新进入且保留本地关系', async () => {
    mockMine.mockResolvedValue(mineResponse({ draft: draftView([J45]) }))
    const w = await mountWorkbench()

    mockSubmit.mockRejectedValueOnce(new ApiRequestError(409, 'STAGE_MISMATCH', '阶段不匹配'))
    await w.get('[data-testid="submit-relation"]').trigger('click')
    await flushPromises()

    expect(w.get('[data-testid="relation-submit-error"]').attributes('role')).toBe('alert')
    expect(w.get('[data-testid="relation-submit-error"]').text()).toBe(
      '当前阶段已变化，请返回我的任务后重新进入。',
    )
    expect(expressionList(w)).toEqual(['J(P4, P5)'])
    expect(w.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="add-relation"]').attributes('disabled')).toBeUndefined()
  })

  it('保存草稿与提交载荷包含由图示 emit 的新布局，关系数据保持不变', async () => {
    mockMine.mockResolvedValue(mineResponse({ draft: draftView([J45], null) }))
    const w = await mountWorkbench()
    const diagram = diagramStub()

    expect(diagram.props('relations')).toEqual([J45])
    expect(diagram.props('layout')).toBeNull()
    expect(w.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeDefined()

    const newLayout = { nodes: { 'element:e4': { x: 120, y: 80 } } }
    await emitLayout(newLayout)

    expect(diagram.props('layout')).toEqual(newLayout)
    expect(diagram.props('relations')).toEqual([J45])
    expect(expressionList(w)).toEqual(['J(P4, P5)'])
    expect(relationOperandCount(w)).toBe(1)
    expect(w.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeUndefined()
    expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeUndefined()
    expect(w.text()).toContain('有未保存的修改')

    // 撤销布局修改恢复旧布局，关系不变；重做恢复新布局。
    await w.get('[data-testid="undo-relation"]').trigger('click')
    expect(diagram.props('layout')).toBeNull()
    expect(diagram.props('relations')).toEqual([J45])
    await w.get('[data-testid="redo-relation"]').trigger('click')
    expect(diagram.props('layout')).toEqual(newLayout)
    expect(diagram.props('relations')).toEqual([J45])

    await w.get('[data-testid="save-relation-draft"]').trigger('click')
    await flushPromises()
    expect(mockSaveDraft).toHaveBeenCalledTimes(1)
    const [, , token, savedRelations, savedLayout] = mockSaveDraft.mock.calls[0]
    expect(token).toBe('test-token')
    expect(savedRelations).toEqual([J45])
    expect(savedLayout).toEqual(newLayout)
    expect(w.text()).toContain('草稿已保存，可稍后继续')

    await w.get('[data-testid="submit-relation"]').trigger('click')
    await flushPromises()
    expect(mockSubmit).toHaveBeenCalledTimes(1)
    const [, , , , submittedRelations, submittedLayout] = mockSubmit.mock.calls[0]
    expect(submittedRelations).toEqual([J45])
    expect(submittedLayout).toEqual(newLayout)
    expect(w.text()).toContain('提交成功')
  })

  it('图示 emit 仅写布局：撤销栈上限 50，更早的布局历史被截断', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    for (let index = 1; index <= 53; index += 1) {
      await emitLayout({ nodes: { 'element:e1': { x: index, y: 0 } } })
    }
    expect(diagramStub().props('layout')).toEqual({ nodes: { 'element:e1': { x: 53, y: 0 } } })
    expect(expressionList(w)).toEqual([])

    for (let index = 0; index < 50; index += 1) {
      await w.get('[data-testid="undo-relation"]').trigger('click')
    }
    // 50 次撤销后回到第 3 次布局修改后的状态，更早的历史已被截断。
    expect(diagramStub().props('layout')).toEqual({ nodes: { 'element:e1': { x: 3, y: 0 } } })
    expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeDefined()
    await w.get('[data-testid="undo-relation"]').trigger('click')
    expect(diagramStub().props('layout')).toEqual({ nodes: { 'element:e1': { x: 3, y: 0 } } })

    await w.get('[data-testid="redo-relation"]').trigger('click')
    expect(diagramStub().props('layout')).toEqual({ nodes: { 'element:e1': { x: 4, y: 0 } } })
    expect(expressionList(w)).toEqual([])
  })

  it('保存草稿普通失败时保留 dirty 与关系并显示错误，再次保存可成功', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    await w.get('[data-element-operand="e1"]').trigger('click')
    await w.get('[data-element-operand="e2"]').trigger('click')
    await w.get('[data-testid="add-relation"]').trigger('click')
    mockSaveDraft.mockRejectedValueOnce(new ApiRequestError(0, 'NETWORK_ERROR', '无法连接到后端服务'))

    await w.get('[data-testid="save-relation-draft"]').trigger('click')
    await flushPromises()

    expect(w.get('[data-testid="relation-save-error"]').attributes('role')).toBe('alert')
    expect(w.get('[data-testid="relation-save-error"]').text()).toContain('无法连接到后端服务')
    expect(w.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeUndefined()
    expect(w.get('.aw-save-status').text()).toContain('草稿尚未保存')
    expect(expressionList(w)).toEqual(['S(P1, P2)'])
    expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeUndefined()

    await w.get('[data-testid="save-relation-draft"]').trigger('click')
    await flushPromises()
    expect(mockSaveDraft).toHaveBeenCalledTimes(2)
    expect(w.find('[data-testid="relation-save-error"]').exists()).toBe(false)
    expect(w.text()).toContain('草稿已保存，可稍后继续')
    expect(w.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeDefined()
    expect(mockSaveDraft.mock.calls[1][3]).toEqual([
      { key: 'R1', kind: 'S', operands: [el('e1'), el('e2')] },
    ])
    expect(mockSaveDraft.mock.calls[1][4]).toBeNull()
  })

  it('保存草稿返回 409 STAGE_LOCKED 后进入只读，保留本地关系并提示不可再写入', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    await w.get('[data-element-operand="e1"]').trigger('click')
    await w.get('[data-element-operand="e2"]').trigger('click')
    await w.get('[data-testid="add-relation"]').trigger('click')
    mockSaveDraft.mockRejectedValueOnce(new ApiRequestError(409, 'STAGE_LOCKED', '当前阶段已锁定'))

    await w.get('[data-testid="save-relation-draft"]').trigger('click')
    await flushPromises()

    expect(w.text()).toContain('当前阶段正在裁定，标注已锁定；页面只读，保存和提交已禁用。')
    expect(w.get('[data-testid="relation-save-error"]').text()).toContain(
      '未保存的修改无法再写入',
    )
    expect(expressionList(w)).toEqual(['S(P1, P2)'])
    expect(w.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="submit-relation"]').attributes('disabled')).toBeDefined()
    expect(diagramStub().props('readonly')).toBe(true)
    expect(w.get('.aw-save-status').text()).toBe('当前阶段只读')
  })

  it('锁定或不可写时禁用一切写操作，图示只读且 emit 布局被忽略，仍可查看列表与校验', async () => {
    const lockedLayout = { nodes: { 'element:e4': { x: 1, y: 2 } } }
    mockMine.mockResolvedValue(
      mineResponse({
        stageStatus: 'adjudicating',
        locked: true,
        writable: false,
        draft: draftView([J45, S12], lockedLayout),
      }),
    )
    const locked = await mountWorkbench()

    expect(locked.text()).toContain('当前阶段正在裁定，标注已锁定；页面只读，保存和提交已禁用。')
    for (const testId of [
      'save-relation-draft',
      'submit-relation',
      'undo-relation',
      'redo-relation',
      'add-relation',
    ]) {
      expect(locked.get(`[data-testid="${testId}"]`).attributes('disabled')).toBeDefined()
    }
    expect(locked.get('[data-element-operand="e1"]').attributes('disabled')).toBeDefined()
    expect(locked.get('[data-relation-operand="R1"]').attributes('disabled')).toBeDefined()
    expect(locked.get('[data-remove-relation="R1"]').attributes('disabled')).toBeDefined()
    expect(locked.get('[data-relation-kind="S"]').attributes('disabled')).toBeDefined()
    expect(diagramStub().props('readonly')).toBe(true)
    expect(expressionList(locked)).toEqual(['J(P4, P5)', 'S(P1, P2)'])
    expect(locked.get('[data-element-operand="e2"]').text()).toContain(
      'GM 一般规范判断 / GM-L 法律条文',
    )
    expect(locked.get('.aw-validation [role="status"]').text()).toContain('全部关系结构合法，可提交')

    await locked.get('[data-element-operand="e1"]').trigger('click')
    await locked.get('[data-relation-operand="R1"]').trigger('click')
    expect(basketKeys(locked)).toEqual([])

    // 即使图示在只读状态下仍发出 update:layout，视图也必须忽略。
    await emitLayout({ nodes: { 'element:e1': { x: 99, y: 99 } } })
    expect(diagramStub().props('layout')).toEqual(lockedLayout)
    expect(diagramStub().props('relations')).toEqual([J45, S12])
    expect(locked.get('[data-testid="undo-relation"]').attributes('disabled')).toBeDefined()
    expect(locked.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeDefined()

    mockMine.mockResolvedValue(
      mineResponse({ stageStatus: 'annotating', locked: false, writable: false }),
    )
    const notWritable = await mountWorkbench()
    expect(notWritable.text()).toContain('当前阶段不可写，页面只读。请返回“我的任务”查看当前状态。')
    expect(notWritable.get('[data-testid="add-relation"]').attributes('disabled')).toBeDefined()
    expect(notWritable.get('[data-testid="submit-relation"]').attributes('disabled')).toBeDefined()
    expect(diagramStub().props('readonly')).toBe(true)
  })

  it('切换文书重新加载后清空撤销栈、操作数篮、待确认删除与未保存标记', async () => {
    mockMine.mockResolvedValue(mineResponse({ draft: draftView([J45, M_J45_P2]) }))
    const w = await mountWorkbench()

    await w.get('[data-remove-relation="R1"]').trigger('click')
    expect(w.find('[data-relation-item="R1"] [role="alert"]').exists()).toBe(true)
    await w.get('[data-element-operand="e3"]').trigger('click')
    await w.get('[data-element-operand="e4"]').trigger('click')
    await w.get('[data-testid="add-relation"]').trigger('click')
    await w.get('[data-element-operand="e5"]').trigger('click')
    expect(basketKeys(w)).toEqual(['e5'])
    expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeUndefined()

    mockMine.mockResolvedValue(
      mineResponse({
        docId: 'doc-2',
        document: {
          id: 'doc-2',
          name: '另一份裁判文书',
          fullText,
          reasoningStart,
          reasoningEnd,
        },
        draft: draftView([S12]),
      }),
    )
    await w.setProps({ docId: 'doc-2' })
    await flushPromises()

    expect(mockMine).toHaveBeenCalledTimes(2)
    expect(mockMine.mock.calls[1][1]).toBe('doc-2')
    expect(w.text()).toContain('另一份裁判文书')
    expect(expressionList(w)).toEqual(['S(P1, P2)'])
    expect(basketKeys(w)).toEqual([])
    expect(w.find('[data-relation-item] [role="alert"]').exists()).toBe(false)
    expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="redo-relation"]').attributes('disabled')).toBeDefined()
    expect(w.get('.aw-save-status').text()).toBe('尚未修改草稿')
    expect(w.get('[data-testid="save-relation-draft"]').attributes('disabled')).toBeDefined()
  })

  it('新增关系后约 5 秒自动保存草稿，载荷包含 relations 与 layout', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()
    await w.get('[data-element-operand="e1"]').trigger('click')
    await w.get('[data-element-operand="e2"]').trigger('click')

    vi.useFakeTimers()
    try {
      await w.get('[data-testid="add-relation"]').trigger('click')
      expect(mockSaveDraft).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(5000)
      await flushPromises()

      expect(mockSaveDraft).toHaveBeenCalledTimes(1)
      expect(mockSaveDraft.mock.calls[0][3]).toEqual([
        { key: 'R1', kind: 'S', operands: [el('e1'), el('e2')] },
      ])
      expect(mockSaveDraft.mock.calls[0][4]).toBeNull()
      expect(w.text()).toContain('草稿已保存，可稍后继续')
      expect(w.get('[data-testid="undo-relation"]').attributes('disabled')).toBeUndefined()
    } finally {
      vi.useRealTimers()
    }
  })

  it('组件卸载后清理自动保存定时器，不再触发草稿保存', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()
    await w.get('[data-element-operand="e1"]').trigger('click')
    await w.get('[data-element-operand="e2"]').trigger('click')

    vi.useFakeTimers()
    try {
      await w.get('[data-testid="add-relation"]').trigger('click')
      w.unmount()
      wrapper = null
      await vi.advanceTimersByTimeAsync(6000)
      await flushPromises()
      expect(mockSaveDraft).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })
})

function relationOperandCount(w: VueWrapper): number {
  return w.findAll('[data-relation-operand]').length
}

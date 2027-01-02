import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ElementWorkbenchView from './ElementWorkbenchView.vue'
import { ApiRequestError } from '@/api/errors'
import {
  getElementMine,
  saveElementDraft,
  submitElement,
  type ElementMineResponse,
} from '@/api/annotations'
import type { StageElement } from '@/domain/annotation'
import { useSessionStore } from '@/stores/session'

vi.mock('@/api/annotations', () => ({
  getElementMine: vi.fn(),
  saveElementDraft: vi.fn(),
  submitElement: vi.fn(),
}))

const mockMine = vi.mocked(getElementMine)
const mockSaveDraft = vi.mocked(saveElementDraft)
const mockSubmit = vi.mocked(submitElement)

const taskId = '01J0000000000000000000000001'
const docId = '01J0000000000000000000000002'

const prefix = '【文书首部】'
const text1 = '甲的主张成立。'
const gapText = '（程序性说明）'
const text2 = '乙应当承担责任。'
const text3 = '因此判决乙赔偿。'
const suffix = '【文书尾部】'
const fullText = prefix + text1 + gapText + text2 + text3 + suffix
const reasoningStart = prefix.length
const el1Start = reasoningStart
const el1End = el1Start + text1.length
const el2Start = el1End + gapText.length
const el2End = el2Start + text2.length
const el3Start = el2End
const el3End = el3Start + text3.length
const reasoningEnd = el3End

type DraftView = NonNullable<ElementMineResponse['draft']>
type VersionView = NonNullable<ElementMineResponse['currentVersion']>

function stageElements(): StageElement[] {
  return [
    { key: 'el-1', seq: 1, start: el1Start, end: el1End, primaryTag: null, subType: null },
    { key: 'el-2', seq: 2, start: el2Start, end: el2End, primaryTag: null, subType: null },
    { key: 'el-3', seq: 3, start: el3Start, end: el3End, primaryTag: null, subType: null },
  ]
}

function draftView(
  elements: DraftView['elements'],
  updatedAt = '2027-01-01T09:00:00',
): DraftView {
  return { elements, updatedAt }
}

function versionView(
  elements: VersionView['elements'],
  submittedAt = '2027-01-01T10:00:00',
): VersionView {
  return { id: 'version-1', submittedAt, elements }
}

function completeDraft(updatedAt = '2027-01-01T11:00:00'): DraftView {
  return draftView(
    [
      { key: 'el-1', primaryTag: 'GM', subType: 'GM-L' },
      { key: 'el-2', primaryTag: 'IS', subType: null },
      { key: 'el-3', primaryTag: 'SF', subType: null },
    ],
    updatedAt,
  )
}

function mineResponse(overrides: Partial<ElementMineResponse> = {}): ElementMineResponse {
  return {
    taskId,
    docId,
    stage: 'element',
    stageStatus: 'annotating',
    locked: false,
    writable: true,
    document: {
      id: docId,
      name: '测试要素标注文书',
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
        path: '/my-tasks/:taskId/element/:docId',
        name: 'element-workbench',
        component: ElementWorkbenchView,
        props: true,
      },
    ],
  })
  await router.push(`/my-tasks/${taskId}/element/${docId}`)
  await router.isReady()
  wrapper = mount(ElementWorkbenchView, {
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

function elementKeys(w: VueWrapper): string[] {
  return w.findAll('[data-element-key]').map((node) => node.attributes('data-element-key') ?? '')
}

beforeEach(() => {
  vi.clearAllMocks()
  mockSaveDraft.mockResolvedValue({
    elements: [],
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

describe('ElementWorkbenchView（008 要素工作台）', () => {
  it('加载中显示加载指示，不提前展示工作台或编辑区', async () => {
    mockMine.mockReturnValue(new Promise<ElementMineResponse>(() => {}))
    const w = await mountWorkbench()

    expect(w.text()).toContain('正在载入要素与标签')
    expect(w.text()).not.toContain('要素工作台加载失败')
    expect(w.find('[data-element-key]').exists()).toBe(false)
    expect(w.find('[data-testid="submit-element"]').exists()).toBe(false)
    expect(w.find('[data-testid="save-element-draft"]').exists()).toBe(false)
  })

  it('加载失败显示错误与重试，重试成功后进入工作台', async () => {
    mockMine
      .mockRejectedValueOnce(new ApiRequestError(500, 'INTERNAL_ERROR', '服务暂时不可用'))
      .mockResolvedValueOnce(mineResponse())
    const w = await mountWorkbench()

    expect(w.text()).toContain('要素工作台加载失败')
    expect(w.text()).toContain('服务暂时不可用')
    expect(w.find('[data-testid="submit-element"]').exists()).toBe(false)
    expect(w.find('[data-element-key]').exists()).toBe(false)

    await buttonByText(w, '重新加载').trigger('click')
    await flushPromises()

    expect(mockMine).toHaveBeenCalledTimes(2)
    expect(w.text()).not.toContain('要素工作台加载失败')
    expect(w.find('[data-testid="submit-element"]').exists()).toBe(true)
    expect(elementKeys(w)).toEqual(['el-1', 'el-2', 'el-3'])
  })

  it('未登录、非本任务标注员、文书不存在与阶段不匹配分别显示可理解提示', async () => {
    mockMine.mockRejectedValueOnce(new ApiRequestError(401, 'UNAUTHORIZED', '未认证'))
    const unauthorized = await mountWorkbench()
    expect(unauthorized.text()).toContain('登录已失效，请重新登录。')
    expect(unauthorized.find('[data-testid="submit-element"]').exists()).toBe(false)

    mockMine.mockRejectedValueOnce(new ApiRequestError(403, 'FORBIDDEN', '无权限'))
    const forbidden = await mountWorkbench()
    expect(forbidden.text()).toContain('当前账号不是本任务的标注员，无法访问这份工作台。')
    expect(forbidden.find('[data-testid="save-element-draft"]').exists()).toBe(false)

    mockMine.mockRejectedValueOnce(new ApiRequestError(404, 'NOT_FOUND', '不存在'))
    const missing = await mountWorkbench()
    expect(missing.text()).toContain('任务或文书不存在。')

    mockMine.mockRejectedValueOnce(new ApiRequestError(409, 'STAGE_MISMATCH', 'stage mismatch'))
    const mismatch = await mountWorkbench()
    expect(mismatch.text()).toContain('当前文书尚未进入要素阶段，或统一版本尚未确认。')
    expect(mismatch.find('[data-element-key]').exists()).toBe(false)
  })

  it('无要素时显示明确空态与原因，不显示正常编辑区', async () => {
    mockMine.mockResolvedValue(mineResponse({ elements: [] }))
    const w = await mountWorkbench()

    expect(w.text()).toContain('暂无可标注的要素')
    expect(w.text()).toContain('尚未形成已确认的统一要素版本')
    expect(w.find('[data-element-key]').exists()).toBe(false)
    expect(w.find('[data-testid="save-element-draft"]').exists()).toBe(false)
    expect(w.find('[data-testid="submit-element"]').exists()).toBe(false)
    expect(w.find('[data-testid="element-tag-picker"]').exists()).toBe(false)
    expect(w.text()).not.toContain('要素工作台加载失败')
  })

  it('按序号显示 P1..Pn 与原文，原文区包含要素间上下文且边界只读', async () => {
    const reordered = stageElements()
    mockMine.mockResolvedValue(
      mineResponse({ elements: [reordered[1], reordered[0], reordered[2]] }),
    )
    const w = await mountWorkbench()

    expect(elementKeys(w)).toEqual(['el-1', 'el-2', 'el-3'])
    expect(
      w.findAll('[data-element-segment]').map((node) => node.attributes('data-element-segment')),
    ).toEqual(['el-1', 'el-2', 'el-3'])
    expect(w.get('[data-element-key="el-1"]').text()).toContain('P1')
    expect(w.get('[data-element-key="el-2"]').text()).toContain('P2')
    expect(w.get('[data-element-key="el-3"]').text()).toContain('P3')
    expect(w.get('[data-element-key="el-1"]').text()).toContain(text1)
    expect(w.get('[data-element-key="el-2"]').text()).toContain(text2)
    expect(w.get('[data-element-key="el-3"]').text()).toContain(text3)
    expect(w.get('[data-element-key="el-1"]').text()).toContain('待分配')

    const textArea = w.get('.aw-text')
    expect(textArea.text()).toContain(text1)
    expect(textArea.text()).toContain(gapText)
    expect(textArea.text()).toContain(text2)
    expect(textArea.text()).toContain(text3)
    expect(textArea.text()).not.toContain(prefix)
    expect(textArea.text()).not.toContain(suffix)
    expect(w.get('[data-element-segment="el-1"]').text()).toContain('P1')
    expect(w.get('[data-element-segment="el-1"]').text()).toContain(text1)

    // 要素阶段不可增删要素、不可修改原文或起止边界：页面不提供任何输入控件或增删按钮。
    expect(w.findAll('input, textarea, select')).toHaveLength(0)
    const buttonTexts = w.findAll('button').map((button) => button.text())
    expect(buttonTexts.some((text) => text.includes('添加要素') || text.includes('删除要素'))).toBe(false)
    expect(buttonTexts.some((text) => text.includes('合并') || text.includes('拆分'))).toBe(false)
  })

  it('选中要素后选择 GM 再选 GM-L 立即更新列表与统计，保存草稿携带完整标签', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    expect(w.text()).toContain('先在原文或要素列表中点选一个要素')
    expect(w.find('#element-tag-title').text()).toBe('标签分配')
    expect(w.find('[data-testid="element-tag-picker"]').exists()).toBe(false)
    expect(w.get('[data-testid="save-element-draft"]').attributes('disabled')).toBeDefined()

    await w.get('[data-element-key="el-2"]').trigger('click')
    expect(w.find('#element-tag-title').text()).toContain('P2')
    expect(w.find('[data-testid="element-tag-picker"]').exists()).toBe(true)

    await w.get('[data-tag="GM"]').trigger('click')
    expect(w.get('[data-element-key="el-2"]').text()).toContain('GM 一般规范判断（缺少子类型）')
    expect(w.get('[data-element-key="el-2"]').text()).toContain('缺少子类型')
    expect(w.get('[data-testid="count-incomplete"]').text()).toBe('1')
    expect(w.get('[data-testid="count-annotated"]').text()).toBe('0')
    expect(w.get('[data-testid="count-unassigned"]').text()).toBe('2')
    expect(w.get('[data-testid="save-element-draft"]').attributes('disabled')).toBeUndefined()

    await w.get('[data-subtype="GM-L"]').trigger('click')
    expect(w.get('[data-element-key="el-2"]').text()).toContain('GM 一般规范判断 / GM-L 法律条文')
    expect(w.get('[data-element-key="el-2"]').text()).toContain('已标注')
    expect(w.get('[data-testid="count-incomplete"]').text()).toBe('0')
    expect(w.get('[data-testid="count-annotated"]').text()).toBe('1')
    expect(w.get('[data-testid="count-unassigned"]').text()).toBe('2')
    expect(w.text()).toContain('有未保存的修改，将在停止编辑约 5 秒后自动保存')
    expect(w.get('.aw-validation [role="status"]').text()).toContain('尚有 2 项需要补全')

    mockSaveDraft.mockResolvedValueOnce({
      elements: [
        { key: 'el-1', primaryTag: null, subType: null },
        { key: 'el-2', primaryTag: 'GM', subType: 'GM-L' },
        { key: 'el-3', primaryTag: null, subType: null },
      ],
      updatedAt: '2027-01-02T10:00:00',
    })
    await w.get('[data-testid="save-element-draft"]').trigger('click')
    await flushPromises()

    expect(mockSaveDraft).toHaveBeenCalledTimes(1)
    const [calledTaskId, calledDocId, token, payload] = mockSaveDraft.mock.calls[0]
    expect([calledTaskId, calledDocId, token]).toEqual([taskId, docId, 'test-token'])
    expect(payload).toEqual([
      { key: 'el-1', primaryTag: null, subType: null },
      { key: 'el-2', primaryTag: 'GM', subType: 'GM-L' },
      { key: 'el-3', primaryTag: null, subType: null },
    ])
    expect(w.text()).toContain('草稿已保存，可稍后继续')
    expect(w.get('[data-testid="save-element-draft"]').attributes('disabled')).toBeDefined()
  })

  it('SM 选择 SM-C 后改为 GM 会立即清空原 SM-C，且 GM 只提供自身允许的子类型', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    await w.get('[data-element-key="el-1"]').trigger('click')
    await w.get('[data-tag="SM"]').trigger('click')
    expect(w.find('[data-subtype="SM-C"]').exists()).toBe(true)
    expect(w.find('[data-subtype="SM"]').exists()).toBe(true)
    await w.get('[data-subtype="SM-C"]').trigger('click')
    expect(w.get('[data-element-key="el-1"]').text()).toContain(
      'SM 个别规范判断 / SM-C 合同及合同解释',
    )
    expect(w.get('[data-tag="SM"]').attributes('aria-pressed')).toBe('true')
    expect(w.get('[data-subtype="SM-C"]').attributes('aria-pressed')).toBe('true')

    await w.get('[data-tag="GM"]').trigger('click')
    expect(w.find('[data-subtype="SM-C"]').exists()).toBe(false)
    expect(w.find('[data-subtype="GM-L"]').exists()).toBe(true)
    expect(w.get('[data-element-key="el-1"]').text()).toContain('GM 一般规范判断（缺少子类型）')
    expect(w.get('[data-element-key="el-1"]').text()).not.toContain('SM-C')
    expect(w.find('[data-subtype="GM-L"]').attributes('aria-pressed')).toBe('false')

    await w.get('[data-testid="save-element-draft"]').trigger('click')
    await flushPromises()
    const payload = mockSaveDraft.mock.calls[0][3]
    expect(payload[0]).toEqual({ key: 'el-1', primaryTag: 'GM', subType: null })
  })

  it('切换“全部 / 未标注 / 已标注”过滤只影响列出与高亮，不改变标签数据与计数', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    await w.get('[data-element-key="el-1"]').trigger('click')
    await w.get('[data-tag="GM"]').trigger('click')
    await w.get('[data-subtype="GM-L"]').trigger('click')
    await w.get('[data-element-key="el-2"]').trigger('click')
    await w.get('[data-tag="SM"]').trigger('click')

    expect(w.get('[data-filter="all"]').text()).toContain('3')
    expect(w.get('[data-filter="unassigned"]').text()).toContain('1')
    expect(w.get('[data-filter="assigned"]').text()).toContain('2')

    await w.get('[data-filter="unassigned"]').trigger('click')
    expect(elementKeys(w)).toEqual(['el-3'])
    expect(w.get('[data-element-segment="el-1"]').classes()).toContain('is-dimmed')
    expect(w.get('[data-element-segment="el-2"]').classes()).toContain('is-dimmed')
    expect(w.get('[data-element-segment="el-3"]').classes()).not.toContain('is-dimmed')
    expect(w.get('[data-element-segment="el-3"]').classes()).toContain('is-highlighted')
    expect(w.get('[data-testid="count-annotated"]').text()).toBe('1')
    expect(w.get('[data-testid="count-incomplete"]').text()).toBe('1')
    expect(w.get('[data-testid="count-unassigned"]').text()).toBe('1')

    await w.get('[data-filter="assigned"]').trigger('click')
    expect(elementKeys(w)).toEqual(['el-1', 'el-2'])
    expect(w.get('[data-element-segment="el-3"]').classes()).toContain('is-dimmed')
    expect(w.get('[data-element-segment="el-1"]').classes()).not.toContain('is-dimmed')

    await w.get('[data-filter="all"]').trigger('click')
    expect(elementKeys(w)).toEqual(['el-1', 'el-2', 'el-3'])
    expect(w.get('[data-element-segment="el-3"]').classes()).not.toContain('is-dimmed')
    expect(w.get('[data-element-key="el-1"]').text()).toContain('GM 一般规范判断 / GM-L 法律条文')
    expect(w.get('[data-element-key="el-2"]').text()).toContain('SM 个别规范判断（缺少子类型）')
    expect(w.get('[data-element-key="el-3"]').text()).toContain('待分配')

    await w.get('[data-testid="save-element-draft"]').trigger('click')
    await flushPromises()
    expect(mockSaveDraft.mock.calls[0][3]).toEqual([
      { key: 'el-1', primaryTag: 'GM', subType: 'GM-L' },
      { key: 'el-2', primaryTag: 'SM', subType: null },
      { key: 'el-3', primaryTag: null, subType: null },
    ])
  })

  it('保存草稿载荷包含全部要素 key，草稿缺失的要素补为 null，未分配项保持 null', async () => {
    mockMine.mockResolvedValue(
      mineResponse({
        draft: draftView([{ key: 'el-2', primaryTag: 'SS', subType: null }]),
      }),
    )
    const w = await mountWorkbench()

    expect(w.get('[data-element-key="el-1"]').text()).toContain('待分配')
    expect(w.get('[data-element-key="el-2"]').text()).toContain('SS 总结性陈述')
    expect(w.get('[data-element-key="el-3"]').text()).toContain('待分配')

    await w.get('[data-element-key="el-2"]').trigger('click')
    await w.get('[data-tag="GF"]').trigger('click')
    await w.get('[data-testid="save-element-draft"]').trigger('click')
    await flushPromises()

    expect(mockSaveDraft).toHaveBeenCalledTimes(1)
    expect(mockSaveDraft.mock.calls[0][3]).toEqual([
      { key: 'el-1', primaryTag: null, subType: null },
      { key: 'el-2', primaryTag: 'GF', subType: null },
      { key: 'el-3', primaryTag: null, subType: null },
    ])
  })

  it('草稿晚于当前有效版本时采用草稿，草稿较早时采用版本，时间缺失时保守采用草稿', async () => {
    const version = versionView(
      [
        { key: 'el-1', primaryTag: 'GM', subType: 'GM-L' },
        { key: 'el-2', primaryTag: 'GM', subType: 'GM-L' },
        { key: 'el-3', primaryTag: 'GM', subType: 'GM-L' },
      ],
      '2027-01-01T10:00:00',
    )
    const draftWithIs = (updatedAt: string) =>
      draftView(
        [
          { key: 'el-1', primaryTag: 'IS', subType: null },
          { key: 'el-2', primaryTag: 'IS', subType: null },
          { key: 'el-3', primaryTag: 'IS', subType: null },
        ],
        updatedAt,
      )

    mockMine.mockResolvedValue(
      mineResponse({ draft: draftWithIs('2027-01-01T11:00:00'), currentVersion: version }),
    )
    const newer = await mountWorkbench()
    expect(newer.get('[data-element-key="el-1"]').text()).toContain('IS 争议焦点')
    expect(newer.get('[data-element-key="el-1"]').text()).not.toContain('GM')

    mockMine.mockResolvedValue(
      mineResponse({ draft: draftWithIs('2027-01-01T09:00:00'), currentVersion: version }),
    )
    const older = await mountWorkbench()
    expect(older.get('[data-element-key="el-1"]').text()).toContain(
      'GM 一般规范判断 / GM-L 法律条文',
    )
    expect(older.text()).toContain('当前有效版本：2027-01-01 10:00')

    mockMine.mockResolvedValue(
      mineResponse({ draft: draftWithIs('not-a-date'), currentVersion: version }),
    )
    const missingTime = await mountWorkbench()
    expect(missingTime.get('[data-element-key="el-1"]').text()).toContain('IS 争议焦点')
  })

  it('存在待分配要素或缺少子类型时拦截提交，不发请求并提示具体要素', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    await w.get('[data-element-key="el-1"]').trigger('click')
    await w.get('[data-tag="GM"]').trigger('click')

    await w.get('[data-testid="submit-element"]').trigger('click')
    expect(mockSubmit).not.toHaveBeenCalled()
    expect(w.get('[data-testid="element-submit-error"]').attributes('role')).toBe('alert')
    expect(w.get('[data-testid="element-submit-error"]').text()).toContain(
      'P1 的 GM 必须选择二级子类型',
    )
    expect(w.get('.aw-issues').text()).toContain('P2 尚未选择一级标签')
    expect(w.get('.aw-issues').text()).toContain('P3 尚未选择一级标签')

    await w.get('[data-testid="clear-element-tag"]').trigger('click')
    expect(w.get('[data-element-key="el-1"]').text()).toContain('待分配')
    await w.get('[data-testid="submit-element"]').trigger('click')
    expect(w.get('[data-testid="element-submit-error"]').text()).toContain('P1 尚未选择一级标签')
    expect(mockSubmit).not.toHaveBeenCalled()

    await w.get('[data-tag="IS"]').trigger('click')
    expect(w.get('[data-element-key="el-1"]').text()).toContain('IS 争议焦点')
    await w.get('[data-testid="submit-element"]').trigger('click')
    expect(w.get('[data-testid="element-submit-error"]').text()).toContain('P2 尚未选择一级标签')
    expect(mockSubmit).not.toHaveBeenCalled()
  })

  it('合法提交携带 requestId 与完整合法 elements，成功后更新版本并清空撤销历史', async () => {
    mockMine.mockResolvedValue(mineResponse({ draft: completeDraft() }))
    const w = await mountWorkbench()

    expect(w.get('[data-element-key="el-1"]').text()).toContain(
      'GM 一般规范判断 / GM-L 法律条文',
    )
    expect(w.get('[data-element-key="el-2"]').text()).toContain('IS 争议焦点')
    expect(w.get('[data-element-key="el-3"]').text()).toContain('SF 个别事实判断')

    await w.get('[data-element-key="el-2"]').trigger('click')
    await w.get('[data-tag="JD"]').trigger('click')
    expect(w.get('[data-testid="undo-element"]').attributes('disabled')).toBeUndefined()

    await w.get('[data-testid="submit-element"]').trigger('click')
    await flushPromises()

    expect(mockSubmit).toHaveBeenCalledTimes(1)
    const [calledTaskId, calledDocId, token, requestId, submitted] = mockSubmit.mock.calls[0]
    expect([calledTaskId, calledDocId, token]).toEqual([taskId, docId, 'test-token'])
    expect(typeof requestId).toBe('string')
    expect(requestId.length).toBeGreaterThanOrEqual(8)
    expect(submitted).toEqual([
      { key: 'el-1', primaryTag: 'GM', subType: 'GM-L' },
      { key: 'el-2', primaryTag: 'JD', subType: null },
      { key: 'el-3', primaryTag: 'SF', subType: null },
    ])
    expect(w.find('[data-testid="element-submit-error"]').exists()).toBe(false)
    expect(w.text()).toContain('提交成功：已生成新版本，当前状态为“待裁定 · 仍可修改提交”')
    expect(w.text()).toContain('当前有效版本：2027-01-02 12:00')
    expect(w.get('[data-testid="undo-element"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="redo-element"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="save-element-draft"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="count-annotated"]').text()).toBe('3')
    expect(w.get('[data-testid="count-unassigned"]').text()).toBe('0')

    await w.get('[data-testid="submit-element"]').trigger('click')
    await flushPromises()
    expect(mockSubmit).toHaveBeenCalledTimes(2)
    expect(mockSubmit.mock.calls[1][3]).not.toBe(requestId)
    expect(mockSubmit.mock.calls[1][4]).toEqual(submitted)
  })

  it('提交返回 422 显示服务端信息且保留编辑，重试复用同一 requestId，内容变更后使用新 requestId', async () => {
    mockMine.mockResolvedValue(mineResponse({ draft: completeDraft() }))
    const w = await mountWorkbench()

    await w.get('[data-element-key="el-2"]').trigger('click')
    await w.get('[data-tag="JD"]').trigger('click')
    mockSubmit.mockRejectedValueOnce(
      new ApiRequestError(422, 'VALIDATION_FAILED', '要素标签校验失败：请检查各要素的标签组合'),
    )

    await w.get('[data-testid="submit-element"]').trigger('click')
    await flushPromises()

    expect(mockSubmit).toHaveBeenCalledTimes(1)
    const firstRequestId = mockSubmit.mock.calls[0][3]
    expect(w.get('[data-testid="element-submit-error"]').text()).toContain(
      '要素标签校验失败：请检查各要素的标签组合',
    )
    expect(w.get('[data-testid="element-submit-error"]').attributes('role')).toBe('alert')
    expect(w.get('[data-element-key="el-2"]').text()).toContain('JD 判决结果')
    expect(w.get('[data-testid="undo-element"]').attributes('disabled')).toBeUndefined()
    expect(w.get('[data-testid="save-element-draft"]').attributes('disabled')).toBeUndefined()

    await w.get('[data-testid="submit-element"]').trigger('click')
    await flushPromises()
    expect(mockSubmit).toHaveBeenCalledTimes(2)
    expect(mockSubmit.mock.calls[1][3]).toBe(firstRequestId)
    expect(w.text()).toContain('提交成功')

    // 失败后修改内容会清除待重试的 requestId，下一次提交使用新值。
    mockSubmit.mockRejectedValueOnce(new ApiRequestError(500, 'INTERNAL_ERROR', '服务暂时不可用'))
    mockSubmit.mockResolvedValueOnce({
      versionId: 'version-3',
      stageStatus: 'annotating',
      submittedAt: '2027-01-02T13:00:00',
    })
    await w.get('[data-element-key="el-3"]').trigger('click')
    await w.get('[data-tag="SS"]').trigger('click')
    await w.get('[data-testid="submit-element"]').trigger('click')
    await flushPromises()
    expect(mockSubmit).toHaveBeenCalledTimes(3)
    expect(w.get('[data-testid="element-submit-error"]').text()).toContain('服务暂时不可用')

    await w.get('[data-element-key="el-3"]').trigger('click')
    await w.get('[data-tag="SF"]').trigger('click')
    await w.get('[data-testid="submit-element"]').trigger('click')
    await flushPromises()
    expect(mockSubmit).toHaveBeenCalledTimes(4)
    expect(mockSubmit.mock.calls[3][3]).not.toBe(mockSubmit.mock.calls[2][3])
  })

  it('提交返回 409 STAGE_LOCKED 后进入只读并禁用标签选择、保存与提交', async () => {
    mockMine.mockResolvedValue(mineResponse({ draft: completeDraft() }))
    const w = await mountWorkbench()

    mockSubmit.mockRejectedValueOnce(
      new ApiRequestError(409, 'STAGE_LOCKED', '当前阶段已锁定'),
    )
    await w.get('[data-testid="submit-element"]').trigger('click')
    await flushPromises()

    expect(w.text()).toContain('当前阶段正在裁定，标注已锁定')
    expect(w.get('[data-testid="element-submit-error"]').text()).toContain(
      '当前阶段已进入裁定并锁定，标注内容只读。',
    )
    expect(w.get('[data-testid="submit-element"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="save-element-draft"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="undo-element"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-element-key="el-1"]').text()).toContain(
      'GM 一般规范判断 / GM-L 法律条文',
    )

    await w.get('[data-element-key="el-2"]').trigger('click')
    expect(w.get('[data-testid="element-tag-picker"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="clear-element-tag"]').attributes('disabled')).toBeDefined()
    await w.get('[data-tag="JD"]').trigger('click')
    expect(w.get('[data-element-key="el-2"]').text()).toContain('IS 争议焦点')
    expect(w.get('[data-element-key="el-2"]').text()).not.toContain('JD')
  })

  it('保存草稿返回 409 STAGE_LOCKED 后进入只读，保留本地修改并提示不可再写入', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    await w.get('[data-element-key="el-1"]').trigger('click')
    await w.get('[data-tag="IS"]').trigger('click')
    mockSaveDraft.mockRejectedValueOnce(
      new ApiRequestError(409, 'STAGE_LOCKED', '当前阶段已锁定'),
    )
    await w.get('[data-testid="save-element-draft"]').trigger('click')
    await flushPromises()

    expect(w.text()).toContain('当前阶段正在裁定，标注已锁定')
    expect(w.get('[data-testid="element-save-error"]').attributes('role')).toBe('alert')
    expect(w.get('[data-testid="element-save-error"]').text()).toContain(
      '未保存的修改无法再写入',
    )
    expect(w.get('[data-element-key="el-1"]').text()).toContain('IS 争议焦点')
    expect(w.get('[data-testid="save-element-draft"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="submit-element"]').attributes('disabled')).toBeDefined()
    expect(w.get('.aw-save-status').text()).toBe('当前阶段只读')
  })

  it('保存草稿普通失败时保留 dirty、显示错误，并可再次手动保存', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    await w.get('[data-element-key="el-1"]').trigger('click')
    await w.get('[data-tag="IS"]').trigger('click')
    mockSaveDraft.mockRejectedValueOnce(new ApiRequestError(0, 'NETWORK_ERROR', '无法连接到后端服务'))
    await w.get('[data-testid="save-element-draft"]').trigger('click')
    await flushPromises()

    expect(w.get('[data-testid="element-save-error"]').text()).toContain('无法连接到后端服务')
    expect(w.get('[data-testid="save-element-draft"]').attributes('disabled')).toBeUndefined()
    expect(w.get('.aw-save-status').text()).toContain('草稿尚未保存')
    expect(w.get('[data-element-key="el-1"]').text()).toContain('IS 争议焦点')

    await w.get('[data-testid="save-element-draft"]').trigger('click')
    await flushPromises()
    expect(mockSaveDraft).toHaveBeenCalledTimes(2)
    expect(w.find('[data-testid="element-save-error"]').exists()).toBe(false)
    expect(w.text()).toContain('草稿已保存，可稍后继续')
    expect(w.get('[data-testid="save-element-draft"]').attributes('disabled')).toBeDefined()
  })

  it('裁定锁定或不可写时禁用保存、提交、撤销重做、标签选择与清空标签', async () => {
    mockMine.mockResolvedValue(
      mineResponse({ stageStatus: 'adjudicating', locked: true, writable: false, draft: completeDraft() }),
    )
    const locked = await mountWorkbench()

    expect(locked.text()).toContain('当前阶段正在裁定，标注已锁定；页面只读，保存和提交已禁用。')
    for (const testId of [
      'save-element-draft',
      'submit-element',
      'undo-element',
      'redo-element',
    ]) {
      expect(locked.get(`[data-testid="${testId}"]`).attributes('disabled')).toBeDefined()
    }
    await locked.get('[data-element-key="el-1"]').trigger('click')
    expect(locked.get('[data-testid="element-tag-picker"]').attributes('disabled')).toBeDefined()
    expect(locked.get('[data-testid="clear-element-tag"]').attributes('disabled')).toBeDefined()
    expect(locked.text()).toContain('当前阶段只读，标签选择已禁用。')
    await locked.get('[data-tag="IS"]').trigger('click')
    expect(locked.get('[data-element-key="el-1"]').text()).toContain(
      'GM 一般规范判断 / GM-L 法律条文',
    )
    expect(locked.get('[data-testid="save-element-draft"]').attributes('disabled')).toBeDefined()

    mockMine.mockResolvedValue(
      mineResponse({ stageStatus: 'annotating', locked: false, writable: false }),
    )
    const notWritable = await mountWorkbench()
    expect(notWritable.text()).toContain('当前阶段不可写，页面只读。请返回“我的任务”查看当前状态。')
    expect(
      notWritable.get('[data-testid="submit-element"]').attributes('disabled'),
    ).toBeDefined()
    expect(
      notWritable.get('[data-testid="save-element-draft"]').attributes('disabled'),
    ).toBeDefined()
  })

  it('撤销与重做恢复标签并保留选中要素，按钮按可用状态切换', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()
    const item = () => w.get('[data-element-key="el-1"]')

    expect(w.get('[data-testid="undo-element"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="redo-element"]').attributes('disabled')).toBeDefined()

    await item().trigger('click')
    await w.get('[data-tag="GM"]').trigger('click')
    await w.get('[data-subtype="GM-L"]').trigger('click')
    expect(item().text()).toContain('GM 一般规范判断 / GM-L 法律条文')
    expect(w.get('[data-testid="undo-element"]').attributes('disabled')).toBeUndefined()
    expect(w.get('[data-testid="redo-element"]').attributes('disabled')).toBeDefined()

    await w.get('[data-testid="undo-element"]').trigger('click')
    expect(item().text()).toContain('GM 一般规范判断（缺少子类型）')
    expect(w.find('#element-tag-title').text()).toContain('P1')
    expect(w.get('[data-tag="GM"]').attributes('aria-pressed')).toBe('true')
    expect(w.get('[data-testid="redo-element"]').attributes('disabled')).toBeUndefined()

    await w.get('[data-testid="undo-element"]').trigger('click')
    expect(item().text()).toContain('待分配')
    expect(w.get('[data-testid="undo-element"]').attributes('disabled')).toBeDefined()

    await w.get('[data-testid="redo-element"]').trigger('click')
    expect(item().text()).toContain('GM 一般规范判断（缺少子类型）')
    await w.get('[data-testid="redo-element"]').trigger('click')
    expect(item().text()).toContain('GM 一般规范判断 / GM-L 法律条文')
    expect(w.get('[data-testid="redo-element"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="save-element-draft"]').attributes('disabled')).toBeUndefined()
  })

  it('撤销栈最多保留 50 个快照，更早的历史不再可撤销', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()
    const item = () => w.get('[data-element-key="el-1"]')

    await item().trigger('click')
    await w.get('[data-tag="GM"]').trigger('click') // 第 1 次修改：GM（缺少子类型）
    const subtypeCodes = ['GM-L', 'GM-I']
    for (let index = 0; index < 52; index += 1) {
      // 第 2..53 次修改：GM-L、GM-I 交替，最终为 GM-I
      await w.get(`[data-subtype="${subtypeCodes[index % 2]}"]`).trigger('click')
    }
    expect(item().text()).toContain('GM 一般规范判断 / GM-I 法律解释')

    for (let index = 0; index < 50; index += 1) {
      await w.get('[data-testid="undo-element"]').trigger('click')
    }
    // 50 次撤销后回到第 3 次修改后的状态（GM-I），更早的历史已被截断。
    expect(item().text()).toContain('GM 一般规范判断 / GM-I 法律解释')
    expect(w.get('[data-testid="undo-element"]').attributes('disabled')).toBeDefined()
    await w.get('[data-testid="undo-element"]').trigger('click')
    expect(item().text()).toContain('GM 一般规范判断 / GM-I 法律解释')

    await w.get('[data-testid="redo-element"]').trigger('click')
    expect(item().text()).toContain('GM 一般规范判断 / GM-L 法律条文')
  })

  it('切换文书重新加载后清空撤销栈、选中状态、过滤与未保存标记', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    await w.get('[data-element-key="el-1"]').trigger('click')
    await w.get('[data-tag="IS"]').trigger('click')
    await w.get('[data-filter="unassigned"]').trigger('click')
    expect(w.get('[data-testid="undo-element"]').attributes('disabled')).toBeUndefined()
    expect(w.find('#element-tag-title').text()).toContain('P1')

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
      }),
    )
    await w.setProps({ docId: 'doc-2' })
    await flushPromises()

    expect(mockMine).toHaveBeenCalledTimes(2)
    expect(mockMine.mock.calls[1][1]).toBe('doc-2')
    expect(w.text()).toContain('另一份裁判文书')
    expect(w.get('[data-testid="undo-element"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="redo-element"]').attributes('disabled')).toBeDefined()
    expect(w.find('#element-tag-title').text()).toBe('标签分配')
    expect(w.get('[data-element-key="el-1"]').text()).toContain('待分配')
    expect(w.get('[data-filter="all"]').attributes('aria-pressed')).toBe('true')
    expect(w.get('[data-testid="save-element-draft"]').attributes('disabled')).toBeDefined()
    expect(w.get('.aw-save-status').text()).toBe('尚未修改草稿')
  })

  it('修改后约 5 秒自动保存草稿，保存成功更新状态', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()
    await w.get('[data-element-key="el-2"]').trigger('click')

    vi.useFakeTimers()
    try {
      await w.get('[data-tag="IS"]').trigger('click')
      expect(mockSaveDraft).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(5000)
      await flushPromises()

      expect(mockSaveDraft).toHaveBeenCalledTimes(1)
      expect(mockSaveDraft.mock.calls[0][3]).toEqual([
        { key: 'el-1', primaryTag: null, subType: null },
        { key: 'el-2', primaryTag: 'IS', subType: null },
        { key: 'el-3', primaryTag: null, subType: null },
      ])
      expect(w.text()).toContain('草稿已保存，可稍后继续')
      expect(w.get('[data-testid="undo-element"]').attributes('disabled')).toBeUndefined()
    } finally {
      vi.useRealTimers()
    }
  })

  it('组件卸载后清理自动保存定时器，不再触发草稿保存', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()
    await w.get('[data-element-key="el-1"]').trigger('click')

    vi.useFakeTimers()
    try {
      await w.get('[data-tag="IS"]').trigger('click')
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

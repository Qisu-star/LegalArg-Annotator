import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CuttingWorkbenchView from './CuttingWorkbenchView.vue'
import { ApiRequestError } from '@/api/errors'
import {
  getCuttingMine,
  saveCuttingDraft,
  submitCutting,
  type AnnotationMineResponse,
} from '@/api/annotations'
import { useSessionStore } from '@/stores/session'

vi.mock('@/api/annotations', () => ({
  getCuttingMine: vi.fn(),
  saveCuttingDraft: vi.fn(),
  submitCutting: vi.fn(),
}))

const mockMine = vi.mocked(getCuttingMine)
const mockSaveDraft = vi.mocked(saveCuttingDraft)
const mockSubmit = vi.mocked(submitCutting)

const reasoning = '甲。乙，丙；丁'
const prefix = '开头'

function mineResponse(overrides: Partial<AnnotationMineResponse> = {}): AnnotationMineResponse {
  return {
    taskId: '01J0000000000000000000000001',
    docId: '01J0000000000000000000000002',
    stage: 'cutting',
    stageStatus: 'annotating',
    locked: false,
    writable: true,
    document: {
      id: '01J0000000000000000000000002',
      name: '测试裁判文书',
      fullText: prefix + reasoning,
      reasoningStart: prefix.length,
      reasoningEnd: prefix.length + reasoning.length,
    },
    draft: null,
    currentVersion: null,
    ...overrides,
  }
}

const taskId = '01J0000000000000000000000001'
const docId = '01J0000000000000000000000002'
const localKey = `legalarg:cutting-draft:U1:${taskId}:${docId}`
let pinia: Pinia
let router: Router
let wrapper: VueWrapper | null = null

async function mountWorkbench() {
  pinia = createPinia()
  setActivePinia(pinia)
  const session = useSessionStore()
  session.accessToken = 'test-token'
  session.user = { id: 'U1', username: 'accept_a', displayName: null, accountType: 'normal', permissions: [] }
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/my-tasks', name: 'my-tasks', component: { template: '<div />' } },
      {
        path: '/my-tasks/:taskId/cutting/:docId',
        name: 'cutting-workbench',
        component: CuttingWorkbenchView,
        props: true,
      },
    ],
  })
  await router.push(`/my-tasks/${taskId}/cutting/${docId}`)
  await router.isReady()
  wrapper = mount(RouterView, { global: { plugins: [pinia, router] } })
  await flushPromises()
  return wrapper
}

function buttonByText(text: string) {
  const button = wrapper!.findAll('button').find((candidate) => candidate.text().includes(text))
  if (!button) throw new Error(`button not found: ${text}`)
  return button
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  mockSaveDraft.mockResolvedValue({ units: [], updatedAt: '2026-12-31T15:00:00' })
  mockSubmit.mockResolvedValue({
    versionId: '01J0000000000000000000000010',
    stageStatus: 'pending_adjudication',
    submittedAt: '2026-12-31T15:00:00',
  })
})

afterEach(() => {
  vi.useRealTimers()
  wrapper?.unmount()
  wrapper = null
  localStorage.clear()
})

describe('CuttingWorkbenchView（Spec 006/007 前端）', () => {
  it('首次进入以预切边界开始，支持选中合并、撤销重做和候选边界拆分', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    expect(w.findAll('.cut-unit-item')).toHaveLength(3)
    expect(w.findAll('.cut-piece.is-unit').length).toBeGreaterThanOrEqual(3)
    expect(w.text()).toContain('首次进入：已按一级边界生成预切单元')
    expect(w.text()).toContain('100%')

    await w.findAll('.cut-unit-item')[0].trigger('click')
    await buttonByText('合并下一单元').trigger('click')
    expect(w.findAll('.cut-unit-item')).toHaveLength(2)
    expect(w.text()).toContain('2 个单元')

    await buttonByText('撤销').trigger('click')
    expect(w.findAll('.cut-unit-item')).toHaveLength(3)
    await buttonByText('重做').trigger('click')
    expect(w.findAll('.cut-unit-item')).toHaveLength(2)

    await buttonByText('撤销').trigger('click')
    const split = w.findAll('.cut-boundary.is-interactive')[0]
    await split.trigger('click')
    expect(w.findAll('.cut-unit-item')).toHaveLength(4)
    expect(w.text()).toContain('100%')
  })

  it('保存草稿失败时写入本地兜底，重新进入后可以恢复本地草稿', async () => {
    mockMine.mockResolvedValue(mineResponse())
    mockSaveDraft.mockRejectedValueOnce(new ApiRequestError(0, 'NETWORK_ERROR', '无法连接到后端服务'))
    const w = await mountWorkbench()

    await w.findAll('.cut-unit-item')[0].trigger('click')
    await buttonByText('合并下一单元').trigger('click')
    await buttonByText('保存草稿').trigger('click')
    await flushPromises()

    expect(w.text()).toContain('暂存在本地浏览器')
    const stored = JSON.parse(localStorage.getItem(localKey) ?? 'null') as { units: unknown[] }
    expect(stored.units).toHaveLength(2)

    w.unmount()
    wrapper = null
    mockMine.mockResolvedValue(mineResponse())
    const reopened = await mountWorkbench()
    expect(reopened.find('.cut-recovery').exists()).toBe(true)
    expect(reopened.text()).toContain('检测到未同步的本地草稿')
    await reopened.findAll('button').find((button) => button.text().includes('恢复本地草稿'))!.trigger('click')
    await flushPromises()
    expect(reopened.findAll('.cut-unit-item')).toHaveLength(2)
    expect(reopened.find('.cut-recovery').exists()).toBe(false)
  })

  it('裁定中阶段只读并禁用保存、提交与编辑', async () => {
    mockMine.mockResolvedValue(mineResponse({ stageStatus: 'adjudicating', locked: true, writable: false }))
    const w = await mountWorkbench()

    expect(w.text()).toContain('当前阶段正在裁定，标注已锁定')
    expect(w.get('[data-testid="submit-cutting"]').attributes('disabled')).toBeDefined()
    expect(buttonByText('保存草稿').attributes('disabled')).toBeDefined()
    expect(w.findAll('.cut-piece.is-unit').every((piece) => piece.attributes('disabled') !== undefined)).toBe(true)
  })

  it('合法结果提交携带 requestId 并展示新版本与待裁定状态', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()

    await w.get('[data-testid="submit-cutting"]').trigger('click')
    await flushPromises()

    expect(mockSubmit).toHaveBeenCalledTimes(1)
    const [calledTaskId, calledDocId, calledToken, requestId, submittedUnits] = mockSubmit.mock.calls[0]
    expect([calledTaskId, calledDocId, calledToken]).toEqual([taskId, docId, 'test-token'])
    expect(requestId).toMatch(/\S{8,}/)
    expect(submittedUnits).toHaveLength(3)
    expect(w.text()).toContain('提交成功')
    expect(w.text()).toContain('待裁定')
    expect(w.text()).not.toContain('首次进入：已按一级边界生成预切单元')
  })

  it('提交成功后服务端仍留有较早草稿时，重新进入以当前有效版本为准', async () => {
    const currentUnits = [
      { start: prefix.length, end: prefix.length + 5, seq: 1 },
      { start: prefix.length + 5, end: prefix.length + reasoning.length, seq: 2 },
    ]
    mockMine.mockResolvedValue(
      mineResponse({
        stageStatus: 'pending_adjudication',
        draft: {
          units: [{ start: prefix.length, end: prefix.length + 2 }],
          updatedAt: '2026-12-31T15:00:00',
        },
        currentVersion: {
          id: '01J0000000000000000000000010',
          submittedAt: '2026-12-31T15:05:00',
          units: currentUnits,
        },
      }),
    )
    const w = await mountWorkbench()

    expect(w.findAll('.cut-unit-item')).toHaveLength(2)
    expect(w.text()).toContain('待裁定')
    expect(w.text()).toContain('100%')
    expect(w.text()).not.toContain('首次进入')
  })

  it('提交后又有较新的草稿时，重新进入仍恢复草稿中的编辑', async () => {
    mockMine.mockResolvedValue(
      mineResponse({
        stageStatus: 'pending_adjudication',
        draft: {
          units: [{ start: prefix.length, end: prefix.length + reasoning.length }],
          updatedAt: '2026-12-31T15:10:00',
        },
        currentVersion: {
          id: '01J0000000000000000000000010',
          submittedAt: '2026-12-31T15:05:00',
          units: [
            { start: prefix.length, end: prefix.length + 5, seq: 1 },
            { start: prefix.length + 5, end: prefix.length + reasoning.length, seq: 2 },
          ],
        },
      }),
    )
    const w = await mountWorkbench()

    expect(w.findAll('.cut-unit-item')).toHaveLength(1)
    expect(w.text()).toContain('100%')
    expect(w.text()).not.toContain('首次进入')
  })

  it('加载中显示加载指示，不提前展示可编辑工作台', async () => {
    mockMine.mockReturnValue(new Promise<AnnotationMineResponse>(() => {}))
    const w = await mountWorkbench()

    expect(w.text()).toContain('正在载入文书与切割单元')
    expect(w.find('[data-testid="submit-cutting"]').exists()).toBe(false)
    expect(w.text()).not.toContain('切割工作台加载失败')
  })

  it('加载失败显示错误与重试，重试成功后进入工作台', async () => {
    mockMine
      .mockRejectedValueOnce(new ApiRequestError(500, 'INTERNAL_ERROR', '服务暂时不可用'))
      .mockResolvedValueOnce(mineResponse())
    const w = await mountWorkbench()

    expect(w.text()).toContain('切割工作台加载失败')
    expect(w.text()).toContain('服务暂时不可用')
    expect(w.find('[data-testid="submit-cutting"]').exists()).toBe(false)

    await buttonByText('重新加载').trigger('click')
    await flushPromises()

    expect(mockMine).toHaveBeenCalledTimes(2)
    expect(w.text()).not.toContain('切割工作台加载失败')
    expect(w.find('[data-testid="submit-cutting"]').exists()).toBe(true)
    expect(w.findAll('.cut-unit-item')).toHaveLength(3)
  })

  it('停止编辑约 5 秒自动保存草稿并展示可继续提示', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()
    await w.findAll('.cut-unit-item')[0].trigger('click')

    vi.useFakeTimers()
    try {
      await buttonByText('合并下一单元').trigger('click')
      expect(mockSaveDraft).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(5000)
      await flushPromises()

      expect(mockSaveDraft).toHaveBeenCalledTimes(1)
      expect(w.text()).toContain('草稿已自动保存，可稍后继续')
    } finally {
      vi.useRealTimers()
    }
  })

  it('编辑器失焦时立即保存草稿', async () => {
    mockMine.mockResolvedValue(mineResponse())
    const w = await mountWorkbench()
    await w.findAll('.cut-unit-item')[0].trigger('click')
    await buttonByText('合并下一单元').trigger('click')

    await w.get('.cut-editor').trigger('focusout', { relatedTarget: null })
    await flushPromises()

    expect(mockSaveDraft).toHaveBeenCalledTimes(1)
    expect(w.text()).toContain('草稿已自动保存，可稍后继续')
  })
})

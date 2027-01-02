import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError } from '@/api/errors'
import {
  createExport,
  getTaskResult,
  listTaskExports,
  uploadDiagramAssets,
  type ExportRecord,
  type TaskResult,
} from '@/api/results'
import TaskResultView from './TaskResultView.vue'

vi.mock('@/api/results', () => ({
  getTaskResult: vi.fn(),
  listTaskExports: vi.fn(),
  createExport: vi.fn(),
  uploadDiagramAssets: vi.fn(),
  downloadExport: vi.fn(),
}))

const mockGetTaskResult = vi.mocked(getTaskResult)
const mockListTaskExports = vi.mocked(listTaskExports)
const mockCreateExport = vi.mocked(createExport)
const mockUploadDiagramAssets = vi.mocked(uploadDiagramAssets)

const result: TaskResult = {
  taskId: 'T1',
  taskName: '阶段三结果任务',
  status: 'completed',
  completedAt: '2027-01-02T12:00:00',
  guide: { id: 'G1', name: '阶段三验证指南', version: '1.2' },
  documents: [
    {
      docId: 'D1',
      name: '文书一',
      fullText: '甲乙丙丁',
      reasoningStart: 0,
      reasoningEnd: 4,
      finalAdjudicationVersionId: 'A1',
      confirmedAt: '2027-01-02T12:00:00',
      cuttingUnits: [
        { key: 'K1', seq: 1, start: 0, end: 2 },
        { key: 'K2', seq: 2, start: 2, end: 4 },
      ],
      elements: [
        { key: 'K1', seq: 1, start: 0, end: 2, primaryTag: 'GM', subType: 'GM-L' },
        { key: 'K2', seq: 2, start: 2, end: 4, primaryTag: 'IS', subType: null },
      ],
      relations: [
        { key: 'R1', kind: 'S', operands: [{ kind: 'element', key: 'K1' }, { kind: 'element', key: 'K2' }] },
      ],
      layout: null,
      sourceMappings: [
        { objectRef: 'unit:K1', sourceType: 'inherited', sourceVersionId: 'V0' },
        { objectRef: 'element:K1', sourceType: 'version', sourceVersionId: 'V2' },
        { objectRef: 'relation:R1', sourceType: 'adjudicator', sourceVersionId: null },
      ],
    },
  ],
}

const pendingRecord: ExportRecord = {
  id: 'E1',
  taskId: 'T1',
  format: 'XLSX',
  status: 'pending',
  progress: 0,
  fileName: '我的结果.xlsx',
  guideVersion: '1.2',
  requestedBy: 'U1',
  requestedByName: '标注员',
  createdAt: '2027-01-02T12:01:00',
  downloadable: false,
}

let wrapper: VueWrapper | null = null
let router: Router

beforeEach(async () => {
  setActivePinia(createPinia())
  mockGetTaskResult.mockResolvedValue(result)
  mockListTaskExports.mockResolvedValue([])
  mockCreateExport.mockResolvedValue(pendingRecord)
  mockUploadDiagramAssets.mockResolvedValue({
    uploadId: 'U1',
    taskId: 'T1',
    format: 'PNG',
    assets: [],
    expiresAt: '2027-01-02T12:31:00',
  })
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/my-tasks', name: 'my-tasks', component: { template: '<div />' } },
      { path: '/my-tasks/:taskId/result', name: 'task-result', component: { template: '<div />' } },
    ],
  })
  await router.push('/')
  await router.isReady()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.clearAllMocks()
  vi.useRealTimers()
})

async function mountView() {
  return mount(TaskResultView, {
    props: { taskId: 'T1' },
    global: { plugins: [router] },
  })
}

describe('TaskResultView（Spec 012 结果与导出页面接线）', () => {
  it('任务完成后展示最终结果、指南版本、来源映射并提示导出后不可再编辑', async () => {
    wrapper = await mountView()
    await flushPromises()

    expect(mockGetTaskResult).toHaveBeenCalledWith('T1', null)
    expect(wrapper.text()).toContain('阶段三结果任务 · 最终结果')
    expect(wrapper.text()).toContain('阶段三验证指南 v1.2')
    expect(wrapper.text()).toContain('导出后不可再编辑')
    expect(wrapper.text()).toContain('统一切割单元')
    expect(wrapper.text()).toContain('S(P1, P2)')
    expect(wrapper.text()).toContain('继承（V0）')
    expect(wrapper.text()).toContain('结果已冻结')
    expect(wrapper.find('form.result-export-form').exists()).toBe(true)
  })

  it('多文书任务的最终结果按文书分别展示', async () => {
    const firstDocument = result.documents[0]!
    const secondDocument = {
      ...firstDocument,
      docId: 'D2',
      name: '文书二',
      finalAdjudicationVersionId: 'A2',
    }
    mockGetTaskResult.mockResolvedValueOnce({
      ...result,
      documents: [firstDocument, secondDocument],
    })
    wrapper = await mountView()
    await flushPromises()

    const documents = wrapper.findAll('article.result-document')
    expect(documents).toHaveLength(2)
    expect(documents[0].text()).toContain('文书一')
    expect(documents[1].text()).toContain('文书二')
  })

  it('加载中显示加载反馈，完成后切换为结果', async () => {
    let resolveResult: (value: TaskResult) => void = () => undefined
    mockGetTaskResult.mockImplementationOnce(
      () => new Promise<TaskResult>((resolve) => {
        resolveResult = resolve
      }),
    )
    wrapper = await mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('正在加载最终结果')
    expect(wrapper.text()).not.toContain('暂无可导出内容')

    resolveResult(result)
    await flushPromises()
    expect(wrapper.text()).toContain('阶段三结果任务 · 最终结果')
  })

  it('任务未完成时显示明确空态，不展示结果或导出入口', async () => {
    mockGetTaskResult.mockRejectedValue(
      new ApiRequestError(409, 'TASK_NOT_COMPLETED', '任务尚未完成'),
    )
    wrapper = await mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('任务尚未完成')
    expect(wrapper.text()).toContain('最终结果与导出仅在全部文书的关系裁定确认')
    expect(wrapper.find('form.result-export-form').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('统一切割单元')
  })

  it('加载失败显示错误并可重试，不误显示为空结果', async () => {
    mockGetTaskResult.mockRejectedValueOnce(new Error('网络异常'))
    wrapper = await mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('结果加载失败')
    expect(wrapper.text()).toContain('网络异常')
    expect(wrapper.text()).not.toContain('暂无可导出内容')

    mockGetTaskResult.mockResolvedValueOnce(result)
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('阶段三结果任务 · 最终结果')
  })

  it('发起数据导出时携带文件名和 requestId，并展示新记录', async () => {
    mockListTaskExports.mockResolvedValueOnce([]).mockResolvedValueOnce([pendingRecord])
    wrapper = await mountView()
    await flushPromises()

    await wrapper.get('#export-file-name').setValue('我的结果')
    await wrapper.get('form.result-export-form').trigger('submit')
    await flushPromises()

    expect(mockCreateExport).toHaveBeenCalledWith(
      'T1',
      expect.objectContaining({ format: 'XLSX', fileName: '我的结果' }),
      null,
    )
    const payload = mockCreateExport.mock.calls[0][1]
    expect(payload.requestId.length).toBeGreaterThan(0)
    expect(wrapper.text()).toContain('导出任务已创建')
    expect(wrapper.text()).toContain('我的结果.xlsx')
    expect(wrapper.text()).toContain('排队中')
  })

  it('图片导出先上传图示资产，再把 uploadId 传入导出请求', async () => {
    mockListTaskExports.mockResolvedValue([])
    mockCreateExport.mockResolvedValue({
      ...pendingRecord,
      format: 'PNG',
      fileName: '图示.png',
    })
    wrapper = await mountView()
    await flushPromises()

    await wrapper.get('#export-format').setValue('PNG')
    const input = wrapper.get('#diagram-files')
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'diagram.png', {
      type: 'image/png',
    })
    Object.defineProperty(input.element, 'files', {
      value: [file],
      configurable: true,
    })
    await input.trigger('change')
    await wrapper.get('form.result-export-form').trigger('submit')
    await flushPromises()

    expect(mockUploadDiagramAssets).toHaveBeenCalledWith('T1', 'PNG', [file], null)
    expect(mockCreateExport).toHaveBeenCalledWith(
      'T1',
      expect.objectContaining({ format: 'PNG', diagramUploadId: 'U1' }),
      null,
    )
  })

  it('服务端返回非法文件名等错误时展示明确提示', async () => {
    mockCreateExport.mockRejectedValueOnce(
      new ApiRequestError(422, 'VALIDATION_FAILED', '导出文件名包含非法字符'),
    )
    wrapper = await mountView()
    await flushPromises()

    await wrapper.get('form.result-export-form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('导出文件名包含非法字符')
  })
})

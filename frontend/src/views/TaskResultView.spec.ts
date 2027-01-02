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

const diagramMockState = vi.hoisted(() => ({ fail: false }))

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
      setup(props, { expose }) {
        const make = (name: string, mimeType: string) => ({
          blob: new Blob([name], { type: mimeType }),
          fileName: name,
          mimeType,
        })
        expose({
          renderSvg: vi.fn(async () => make('argument-diagram.svg', 'image/svg+xml')),
          renderPng: vi.fn(async () => {
            if (diagramMockState.fail) throw new Error('render failed')
            return make('argument-diagram.png', 'image/png')
          }),
          renderJpeg: vi.fn(async () => make('argument-diagram.jpg', 'image/jpeg')),
        })
        return () =>
          h('div', {
            class: 'argument-diagram-mock',
            'data-elements': Array.isArray(props.elements) ? props.elements.length : 0,
            'data-relations': Array.isArray(props.relations) ? props.relations.length : 0,
            'data-readonly': String(Boolean(props.readonly)),
          })
      },
    }),
  }
})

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
  diagramMockState.fail = false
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
    expect(wrapper.find('.result-diagram').exists()).toBe(true)
    const diagram = wrapper.get('.argument-diagram-mock')
    expect(diagram.attributes('data-elements')).toBe('2')
    expect(diagram.attributes('data-relations')).toBe('1')
    expect(diagram.attributes('data-readonly')).toBe('true')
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
    expect(wrapper.findAll('.argument-diagram-mock')).toHaveLength(2)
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

  it('图片导出自动渲染当前最终版本图示并上传，再把 uploadId 传入导出请求', async () => {
    mockListTaskExports.mockResolvedValue([])
    mockCreateExport.mockResolvedValue({
      ...pendingRecord,
      format: 'PNG',
      fileName: '图示.png',
    })
    wrapper = await mountView()
    await flushPromises()

    await wrapper.get('#export-format').setValue('PNG')
    await wrapper.get('form.result-export-form').trigger('submit')
    await flushPromises()

    expect(mockUploadDiagramAssets).toHaveBeenCalledTimes(1)
    const [taskId, format, files, token] = mockUploadDiagramAssets.mock.calls[0]
    expect(taskId).toBe('T1')
    expect(format).toBe('PNG')
    expect(token).toBeNull()
    expect(files).toHaveLength(1)
    expect(files[0].name).toBe('argument-diagram-1.png')
    expect(files[0].type).toBe('image/png')
    expect(files[0].size).toBeGreaterThan(0)
    expect(mockCreateExport).toHaveBeenCalledWith(
      'T1',
      expect.objectContaining({ format: 'PNG', diagramUploadId: 'U1' }),
      null,
    )
  })

  it('多文书 SVG 导出自动为每份文书渲染并上传图示文件', async () => {
    const firstDocument = result.documents[0]!
    mockGetTaskResult.mockResolvedValueOnce({
      ...result,
      documents: [
        firstDocument,
        { ...firstDocument, docId: 'D2', name: '文书二', finalAdjudicationVersionId: 'A2' },
      ],
    })
    mockListTaskExports.mockResolvedValue([])
    mockCreateExport.mockResolvedValue({
      ...pendingRecord,
      format: 'SVG',
      fileName: '图示.zip',
    })
    wrapper = await mountView()
    await flushPromises()

    await wrapper.get('#export-format').setValue('SVG')
    await wrapper.get('form.result-export-form').trigger('submit')
    await flushPromises()

    expect(mockUploadDiagramAssets).toHaveBeenCalledTimes(1)
    const [, format, files] = mockUploadDiagramAssets.mock.calls[0]
    expect(format).toBe('SVG')
    expect(files.map((file) => file.name)).toEqual([
      'argument-diagram-1.svg',
      'argument-diagram-2.svg',
    ])
    expect(files.every((file) => file.type === 'image/svg+xml')).toBe(true)
    expect(mockCreateExport).toHaveBeenCalledWith(
      'T1',
      expect.objectContaining({ format: 'SVG', diagramUploadId: 'U1' }),
      null,
    )
  })

  it('图示渲染失败时给出明确错误且不创建导出', async () => {
    diagramMockState.fail = true
    wrapper = await mountView()
    await flushPromises()

    await wrapper.get('#export-format').setValue('PNG')
    await wrapper.get('form.result-export-form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('图示渲染失败')
    expect(mockUploadDiagramAssets).not.toHaveBeenCalled()
    expect(mockCreateExport).not.toHaveBeenCalled()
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

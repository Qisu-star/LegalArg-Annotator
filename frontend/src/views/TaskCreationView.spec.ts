import { flushPromises, mount, RouterLinkStub, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listGuides } from '@/api/guides'
import { createTask, extractReasoning, importDocument } from '@/api/tasks'
import { listAssignableUsers } from '@/api/users'
import { SAMPLE_DOCUMENT } from '@/mocks/workspace'
import TaskCreationView from './TaskCreationView.vue'
import type { GuideSummary } from '@/api/guides'
import type { AssignableUser } from '@/api/users'

vi.mock('@/api/guides', () => ({ listGuides: vi.fn() }))
vi.mock('@/api/users', () => ({ listAssignableUsers: vi.fn() }))
vi.mock('@/api/tasks', () => ({
  extractReasoning: vi.fn(),
  importDocument: vi.fn(),
  createTask: vi.fn(),
}))

const mockListGuides = vi.mocked(listGuides)
const mockListAssignableUsers = vi.mocked(listAssignableUsers)
const mockExtractReasoning = vi.mocked(extractReasoning)
const mockImportDocument = vi.mocked(importDocument)
const mockCreateTask = vi.mocked(createTask)

const guide: GuideSummary = {
  id: 'GUIDE0000000000000000000101',
  name: '法律论证结构标注指南',
  version: 'v1.2',
  used: true,
  createdBy: '平台管理员',
  createdAt: '2026-12-20 10:00',
  summary: '标注口径总则：要素、关系与论证结构的基本约定。',
}

const candidates: AssignableUser[] = [
  { id: 'USER00000000000000000000001', username: 'user01', displayName: '陈一鸣', expertEligible: false },
  { id: 'USER00000000000000000000002', username: 'teacher01', displayName: '周予安', expertEligible: false },
  { id: 'USER00000000000000000000003', username: 'student01', displayName: '苏明', expertEligible: false },
  { id: 'USER00000000000000000000004', username: 'expert01', displayName: '顾言', expertEligible: true },
  { id: 'USER00000000000000000000005', username: 'teacher02', displayName: '沈嘉', expertEligible: true },
]

function extractionFor(text: string) {
  const start = text.indexOf('本院认为') + '本院认为'.length
  const end = text.indexOf('判决如下')
  return { start, end, text: text.slice(start, end).trim(), warnings: [] }
}

let wrapper: VueWrapper | null = null

beforeEach(() => {
  setActivePinia(createPinia())
  mockListGuides.mockResolvedValue([guide])
  mockListAssignableUsers.mockResolvedValue(candidates)
  mockExtractReasoning.mockImplementation(async (fullText: string) => extractionFor(fullText))
  mockCreateTask.mockResolvedValue({
    id: 'TASK000000000000000000000001',
    name: '违约金调减争议标注',
    status: 'in_progress',
    documents: [{ id: 'DOC0000000000000000000000001', name: '示例文书', stage: 'cutting', stageStatus: 'annotating' }],
    warnings: [],
  })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.clearAllMocks()
})

async function mountView() {
  wrapper = mount(TaskCreationView, { global: { stubs: { RouterLink: RouterLinkStub } } })
  await flushPromises()
  return wrapper
}

async function clickNext(view: VueWrapper) {
  await view.get('[data-testid="wizard-next"]').trigger('click')
  await flushPromises()
}

async function goToConfirmStep(view: VueWrapper, taskName = '违约金调减争议标注') {
  await view.get('[data-testid="task-name"]').setValue(taskName)
  await clickNext(view)
  await view.findAll('button').find((button) => button.text().includes('填入示例文书'))!.trigger('click')
  await clickNext(view)
  await view.get('[data-testid="extract-reasoning"]').trigger('click')
  await flushPromises()
  await clickNext(view)
}

describe('TaskCreationView（Spec 004 页面接线）', () => {
  it('未填写任务名称时停留在当前步骤并显示关联错误', async () => {
    const w = await mountView()

    expect(w.get('.wizard-steps li.is-active').text()).toContain('选择指南')
    await clickNext(w)

    expect(w.get('.wizard-steps li.is-active').text()).toContain('选择指南')
    expect(w.get('[role="alert"]').text()).toContain('请填写任务名称')
  })

  it('完成五步向导：提取裁判理由、分配人员并创建任务', async () => {
    const w = await mountView()
    await goToConfirmStep(w)

    expect(w.get('.wizard-steps li.is-active').text()).toContain('分配人员')
    await w.get('[data-annotator="user01"]').setValue(true)
    await w.get('[data-annotator="teacher01"]').setValue(true)
    await w.get('[data-testid="adjudicator-select"]').setValue('USER00000000000000000000004')
    await w.get('[data-testid="expert-select"]').setValue('USER00000000000000000000005')
    await clickNext(w)
    expect(w.get('.wizard-steps li.is-active').text()).toContain('确认创建')

    const summary = w.get('.summary-list').text()
    expect(summary).toContain('违约金调减争议标注')
    expect(summary).toContain('法律论证结构标注指南 v1.2')
    expect(summary).toContain('陈一鸣、周予安')
    expect(summary).toContain('沈嘉')

    await w.get('[data-testid="create-task"]').trigger('click')
    await flushPromises()
    expect(mockCreateTask).toHaveBeenCalledWith(
      expect.objectContaining({
        name: '违约金调减争议标注',
        guideId: guide.id,
        annotatorIds: ['USER00000000000000000000001', 'USER00000000000000000000002'],
        adjudicatorId: 'USER00000000000000000000004',
        expertId: 'USER00000000000000000000005',
        documents: [
          expect.objectContaining({
            name: SAMPLE_DOCUMENT.name,
            fullText: SAMPLE_DOCUMENT.fullText,
            reasoningStart: expect.any(Number),
            reasoningEnd: expect.any(Number),
          }),
        ],
      }),
      null,
    )
    expect(w.get('.creation-success').text()).toContain('任务已创建')
    expect(w.get('.creation-success').text()).toContain('切割标注')
  })

  it('标注员不足两人时不能进入确认步骤', async () => {
    const w = await mountView()
    await goToConfirmStep(w, '人数校验任务')

    await w.get('[data-annotator="user01"]').setValue(true)
    await w.get('[data-testid="adjudicator-select"]').setValue('USER00000000000000000000004')
    await clickNext(w)

    expect(w.get('.wizard-steps li.is-active').text()).toContain('分配人员')
    expect(w.get('[role="alert"]').text()).toContain('至少选择 2 名不同的标注员')
  })

  it('上传文书后通过接口导入全文', async () => {
    const w = await mountView()
    await w.get('[data-testid="task-name"]').setValue('导入文书任务')
    await clickNext(w)

    mockImportDocument.mockResolvedValue({
      fileName: '案例.txt',
      fileType: 'txt',
      fullText: '本院认为，被告违约。\n\n判决如下：支付。',
      charCount: 20,
    })
    const file = new File(['本院认为，被告违约。'], '案例.txt', { type: 'text/plain' })
    const input = w.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await flushPromises()

    expect(mockImportDocument).toHaveBeenCalledWith(file, null)
    expect((w.get('[data-testid="document-text"]').element as HTMLTextAreaElement).value).toContain('被告违约')
  })

  it('文书导入失败时显示错误并保留已有全文', async () => {
    const w = await mountView()
    await w.get('[data-testid="task-name"]').setValue('导入失败任务')
    await clickNext(w)
    await w.get('[data-testid="document-text"]').setValue('已有全文')
    mockImportDocument.mockRejectedValue(new Error('仅支持 .txt、.docx、.pdf 文件'))

    const file = new File(['x'], '案例.md', { type: 'text/markdown' })
    const input = w.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await flushPromises()

    expect(w.get('[role="alert"]').text()).toContain('仅支持 .txt、.docx、.pdf 文件')
    expect((w.get('[data-testid="document-text"]').element as HTMLTextAreaElement).value).toBe('已有全文')
  })

  it('确认页对无显示名的人员展示用户名，裁定者与专家不回退为占位符', async () => {
    mockListAssignableUsers.mockResolvedValue([
      { id: 'U1', username: 'raw_ann1', displayName: null, expertEligible: false },
      { id: 'U2', username: 'raw_ann2', displayName: null, expertEligible: false },
      { id: 'U3', username: 'raw_adj', displayName: null, expertEligible: false },
      { id: 'U4', username: 'raw_expert', displayName: null, expertEligible: true },
    ])
    const w = await mountView()
    await goToConfirmStep(w, '无显示名人员任务')

    await w.get('[data-annotator="raw_ann1"]').setValue(true)
    await w.get('[data-annotator="raw_ann2"]').setValue(true)
    await w.get('[data-testid="adjudicator-select"]').setValue('U3')
    await w.get('[data-testid="expert-select"]').setValue('U4')
    await clickNext(w)

    const rows = w.findAll('.summary-list > div')
    const valueFor = (label: string) =>
      rows.find((row) => row.find('dt').text() === label)?.find('dd').text()
    expect(valueFor('标注员')).toBe('raw_ann1、raw_ann2')
    expect(valueFor('裁定者')).toBe('raw_adj')
    expect(valueFor('专家')).toBe('raw_expert')
  })
})

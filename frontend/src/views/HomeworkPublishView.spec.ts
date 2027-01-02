import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HomeworkPublishView from './HomeworkPublishView.vue'
import { loadTeachingGuides, publishHomework } from '@/api/teaching'
import { extractReasoning, importDocument } from '@/api/tasks'
import type { HomeworkDetail } from '@/domain/teaching'
import { TEACHING_DOCUMENT } from '@/mocks/teaching'
import { useSessionStore } from '@/stores/session'

vi.mock('@/api/teaching', () => ({
  loadTeachingGuides: vi.fn(),
  publishHomework: vi.fn(),
}))
vi.mock('@/api/tasks', () => ({
  importDocument: vi.fn(),
  extractReasoning: vi.fn(),
}))

const mockLoadGuides = vi.mocked(loadTeachingGuides)
const mockPublish = vi.mocked(publishHomework)
const mockImportDocument = vi.mocked(importDocument)
const mockExtractReasoning = vi.mocked(extractReasoning)
const REASONING = TEACHING_DOCUMENT.fullText.slice(
  TEACHING_DOCUMENT.reasoningStart,
  TEACHING_DOCUMENT.reasoningEnd,
)

let wrapper: VueWrapper | null = null
let router: Router
let pinia: Pinia

function detail(overrides: Partial<HomeworkDetail> = {}): HomeworkDetail {
  return {
    id: '01JFH3Z9QK8M2T5V7W0X1Y2Z3B',
    title: '新发布的作业',
    type: 'element',
    status: 'published',
    createdAt: '2027-01-02T10:00',
    guide: { id: 'guide-v12', name: '法律论证结构标注指南', version: 'v1.2' },
    document: TEACHING_DOCUMENT,
    referenceAnswer: { elements: [], relations: [] },
    ...overrides,
  }
}

async function mountView(permissions: string[]) {
  pinia = createPinia()
  setActivePinia(pinia)
  const session = useSessionStore()
  session.accessToken = 'test-token'
  session.user = {
    id: 'U1',
    username: 'test_teacher',
    displayName: '陈老师',
    accountType: 'normal',
    permissions: permissions as never,
  }
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/homework', name: 'homework', component: { template: '<div />' } },
      { path: '/homework/new', name: 'homework-publish', component: { template: '<div />' } },
      { path: '/homework/:homeworkId', name: 'homework-detail', component: { template: '<div />' } },
    ],
  })
  await router.push('/homework/new')
  await router.isReady()
  wrapper = mount(HomeworkPublishView, { global: { plugins: [pinia, router] } })
  await flushPromises()
  return wrapper
}

async function fillDocument(w: VueWrapper) {
  await w.get('[data-testid="homework-title"]').setValue('新发布的作业')
  await w.get('[data-testid="homework-document-name"]').setValue('合成教学文书')
  await w.get('[data-testid="homework-document-text"]').setValue(TEACHING_DOCUMENT.fullText)
  await w.get('[data-testid="homework-extract-reasoning"]').trigger('click')
  await flushPromises()
}

async function addElement(
  w: VueWrapper,
  segmentIndex: number,
  primaryTag: string,
  subType?: string,
) {
  await w.get(`[data-segment-index="${segmentIndex}"]`).trigger('click')
  await w.get(`[data-tag="${primaryTag}"]`).trigger('click')
  if (subType) await w.get(`[data-subtype="${subType}"]`).trigger('click')
  await w.get('[data-testid="add-element"]').trigger('click')
}

beforeEach(() => {
  vi.clearAllMocks()
  mockLoadGuides.mockResolvedValue([
    { id: 'guide-v12', name: '法律论证结构标注指南', version: 'v1.2' },
  ])
  mockPublish.mockResolvedValue(detail())
  mockImportDocument.mockResolvedValue({
    fileName: 'judgment.txt',
    fileType: 'txt',
    fullText: TEACHING_DOCUMENT.fullText,
    charCount: TEACHING_DOCUMENT.fullText.length,
  })
  mockExtractReasoning.mockResolvedValue({
    start: TEACHING_DOCUMENT.reasoningStart,
    end: TEACHING_DOCUMENT.reasoningEnd,
    text: REASONING,
    warnings: [],
  })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('HomeworkPublishView（014 教学页面接线）', () => {
  it('必填校验阻止发布，填写文书并提取裁判理由后设置参考答案可发布命题作业', async () => {
    const w = await mountView(['teacher'])
    expect(mockLoadGuides).toHaveBeenCalledWith('test-token')
    expect(w.text()).toContain('请先导入文书并确认裁判理由范围')

    await w.get('form').trigger('submit')
    expect(w.get('[data-testid="publish-error"]').text()).toContain('请填写作业名称')
    expect(mockPublish).not.toHaveBeenCalled()

    await fillDocument(w)
    expect(mockExtractReasoning).toHaveBeenCalledWith(TEACHING_DOCUMENT.fullText, 'test-token')
    expect(w.text()).toContain('已确认范围：')
    await addElement(w, 0, 'GM', 'GM-L')
    await w.get('form').trigger('submit')
    await flushPromises()

    expect(mockPublish).toHaveBeenCalledTimes(1)
    const [payload, token] = mockPublish.mock.calls[0]
    expect(token).toBe('test-token')
    expect(payload).toMatchObject({
      title: '新发布的作业',
      type: 'element',
      guideId: 'guide-v12',
      document: {
        name: '合成教学文书',
        fullText: TEACHING_DOCUMENT.fullText,
        reasoningStart: TEACHING_DOCUMENT.reasoningStart,
        reasoningEnd: TEACHING_DOCUMENT.reasoningEnd,
      },
    })
    expect(payload.answer.elements).toHaveLength(1)
    expect(payload.answer.elements[0]).toMatchObject({ primaryTag: 'GM', subType: 'GM-L' })
    expect(payload.answer.relations).toEqual([])
    expect(w.text()).toContain('作业已发布')
    expect(w.text()).toContain('新发布的作业')
  })

  it('关系作业使用要素集合与关系参考答案，并禁止学生角色进入发布页', async () => {
    const w = await mountView(['teacher'])
    await w.get('[data-testid="homework-title"]').setValue('关系练习')
    await w.get('input[value="relation"]').setValue(true)
    await w.get('[data-testid="homework-document-name"]').setValue('合成教学文书')
    await w.get('[data-testid="homework-document-text"]').setValue(TEACHING_DOCUMENT.fullText)
    await w.get('[data-testid="homework-extract-reasoning"]').trigger('click')
    await flushPromises()
    await addElement(w, 0, 'GM', 'GM-L')
    await addElement(w, 1, 'SM', 'SM')

    await w.get('[data-relation-kind="S"]').trigger('click')
    const operands = w.findAll('[data-operand-id^="element:"]')
    expect(operands).toHaveLength(2)
    await operands[0].trigger('click')
    await operands[1].trigger('click')
    await w.get('[data-testid="add-relation"]').trigger('click')
    await w.get('form').trigger('submit')
    await flushPromises()

    const [payload] = mockPublish.mock.calls[0]
    expect(payload.type).toBe('relation')
    expect(payload.answer.elements).toHaveLength(2)
    expect(payload.answer.relations).toHaveLength(1)
    expect(payload.answer.relations[0].kind).toBe('S')
    expect(payload.answer.relations[0].operands).toHaveLength(2)
    expect(w.text()).toContain('作业已发布')

    const student = await mountView(['student'])
    expect(student.text()).toContain('当前身份不能发布作业')
  })

  it('加载选项失败显示错误与重试', async () => {
    mockLoadGuides.mockRejectedValueOnce(new Error('指南服务不可用'))
    const w = await mountView(['teacher'])
    expect(w.text()).toContain('发布作业页面加载失败')
    expect(w.text()).toContain('指南服务不可用')

    mockLoadGuides.mockResolvedValueOnce([
      { id: 'guide-v12', name: '法律论证结构标注指南', version: 'v1.2' },
    ])
    await w.findAll('button').find((button) => button.text().includes('重新加载'))!.trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="homework-title"]').exists()).toBe(true)
  })

  it('上传文书后填充文件与全文，发布失败保留输入并可重试成功', async () => {
    const w = await mountView(['teacher'])
    const file = new File(['合成文书'], 'judgment.txt', { type: 'text/plain' })
    const input = w.get('[data-testid="homework-document-file"]')
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await flushPromises()

    expect(mockImportDocument).toHaveBeenCalledWith(file, 'test-token')
    expect(
      (w.get('[data-testid="homework-document-name"]').element as HTMLInputElement).value,
    ).toBe('judgment.txt')
    expect(
      (w.get('[data-testid="homework-document-text"]').element as HTMLTextAreaElement).value,
    ).toBe(TEACHING_DOCUMENT.fullText)

    await w.get('[data-testid="homework-title"]').setValue('失败后重试的作业')
    await w.get('[data-testid="homework-extract-reasoning"]').trigger('click')
    await flushPromises()
    await addElement(w, 0, 'GM', 'GM-L')

    mockPublish.mockRejectedValueOnce(new Error('参考答案不合法：示例错误'))
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(w.get('[data-testid="publish-error"]').text()).toContain('参考答案不合法')
    expect(
      (w.get('[data-testid="homework-title"]').element as HTMLInputElement).value,
    ).toBe('失败后重试的作业')

    mockPublish.mockResolvedValueOnce(detail({ title: '失败后重试的作业' }))
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('作业已发布')
  })

  it('未提取裁判理由时阻止发布；提取失败显示错误并可重试', async () => {
    const w = await mountView(['teacher'])
    await w.get('[data-testid="homework-title"]').setValue('新发布的作业')
    await w.get('[data-testid="homework-document-name"]').setValue('合成教学文书')
    await w.get('[data-testid="homework-document-text"]').setValue(TEACHING_DOCUMENT.fullText)
    await w.get('form').trigger('submit')
    expect(w.get('[data-testid="publish-error"]').text()).toContain('请先提取并确认裁判理由范围')
    expect(mockPublish).not.toHaveBeenCalled()

    mockExtractReasoning.mockRejectedValueOnce(new Error('提取服务不可用'))
    await w.get('[data-testid="homework-extract-reasoning"]').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('提取服务不可用')
    expect(w.find('[data-segment-index="0"]').exists()).toBe(false)

    await w.get('[data-testid="homework-extract-reasoning"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-segment-index="0"]').exists()).toBe(true)
  })

  it('修改裁判理由范围会清空已设置的参考答案与提取预览', async () => {
    const w = await mountView(['teacher'])
    await fillDocument(w)
    await addElement(w, 0, 'GM', 'GM-L')
    expect(w.findAll('.teaching-answer-item')).toHaveLength(1)

    const endInput = w.get('[data-testid="homework-reasoning-end"]')
    await endInput.setValue(TEACHING_DOCUMENT.reasoningEnd - 1)
    expect(w.findAll('.teaching-answer-item')).toHaveLength(0)
  })
})

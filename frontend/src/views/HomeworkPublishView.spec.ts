import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HomeworkPublishView from './HomeworkPublishView.vue'
import {
  loadTeachingGuides,
  publishHomework,
  TEACHING_DOCUMENT,
} from '@/mocks/teaching'
import type { HomeworkDetail } from '@/domain/teaching'
import { useSessionStore } from '@/stores/session'

vi.mock('@/mocks/teaching', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/mocks/teaching')>()
  return {
    ...actual,
    loadTeachingGuides: vi.fn(actual.loadTeachingGuides),
    publishHomework: vi.fn(actual.publishHomework),
  }
})

const mockLoadGuides = vi.mocked(loadTeachingGuides)
const mockPublish = vi.mocked(publishHomework)

let wrapper: VueWrapper | null = null
let router: Router
let pinia: Pinia

function detail(overrides: Partial<HomeworkDetail> = {}): HomeworkDetail {
  return {
    id: 'hw-new-1',
    title: '新发布的作业',
    type: 'element',
    status: 'published',
    createdAt: '2026-12-31 19:20',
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

beforeEach(() => {
  vi.clearAllMocks()
  mockLoadGuides.mockResolvedValue([
    { id: 'guide-v12', name: '法律论证结构标注指南', version: 'v1.2' },
  ])
  mockPublish.mockResolvedValue(detail())
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('HomeworkPublishView（014 教学模板）', () => {
  it('必填校验阻止发布，填空题答案后可发布命题作业', async () => {
    const w = await mountView(['teacher'])
    await w.get('form').trigger('submit')
    expect(w.get('[data-testid="publish-error"]').text()).toContain('请填写作业名称')
    expect(mockPublish).not.toHaveBeenCalled()

    await w.get('[data-testid="homework-title"]').setValue('新发布的作业')
    await w.get('[data-testid="fill-sample-answer"]').trigger('click')
    await w.get('form').trigger('submit')
    await flushPromises()

    expect(mockPublish).toHaveBeenCalledTimes(1)
    const payload = mockPublish.mock.calls[0][0]
    expect(payload).toMatchObject({ title: '新发布的作业', type: 'element', guideId: 'guide-v12' })
    expect(payload.answer.elements).toHaveLength(2)
    expect(w.text()).toContain('作业已发布')
    expect(w.text()).toContain('新发布的作业')
  })

  it('关系作业使用要素集合与关系参考答案，并禁止学生角色进入发布页', async () => {
    const w = await mountView(['teacher'])
    await w.get('[data-testid="homework-title"]').setValue('关系练习')
    await w.get('input[value="relation"]').setValue(true)
    await w.get('[data-testid="fill-sample-answer"]').trigger('click')
    await w.get('form').trigger('submit')
    await flushPromises()

    const payload = mockPublish.mock.calls[0][0]
    expect(payload.type).toBe('relation')
    expect(payload.answer.elements).toHaveLength(3)
    expect(payload.answer.relations).toHaveLength(2)
    expect(w.text()).toContain('作业已发布')

    const student = await mountView(['student'])
    expect(student.text()).toContain('当前身份不能发布作业')
  })

  it('加载选项失败显示错误与重试', async () => {
    mockLoadGuides.mockRejectedValueOnce(new Error('指南服务不可用'))
    const w = await mountView(['teacher'])
    expect(w.text()).toContain('发布作业页面加载失败')
    expect(w.text()).toContain('指南服务不可用')

    mockLoadGuides.mockResolvedValueOnce([{ id: 'guide-v12', name: '法律论证结构标注指南', version: 'v1.2' }])
    await w.findAll('button').find((button) => button.text().includes('重新加载'))!.trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="homework-title"]').exists()).toBe(true)
  })
})

import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HomeworkListView from './HomeworkListView.vue'
import type { HomeworkSummary } from '@/domain/teaching'
import { loadHomeworkList } from '@/api/teaching'
import { useSessionStore } from '@/stores/session'

vi.mock('@/api/teaching', () => ({ loadHomeworkList: vi.fn() }))
const mockLoadList = vi.mocked(loadHomeworkList)

let wrapper: VueWrapper | null = null
let router: Router
let pinia: Pinia

const teacherItems: HomeworkSummary[] = [
  {
    id: 'hw-element-1',
    title: '违约责任要素标注练习',
    type: 'element',
    status: 'published',
    createdAt: '2026-12-30 10:20',
    guideName: '法律论证结构标注指南',
    guideVersion: 'v1.2',
    submittedCount: 2,
  },
  {
    id: 'hw-relation-1',
    title: '违约责任关系标注练习',
    type: 'relation',
    status: 'published',
    createdAt: '2026-12-30 10:25',
    guideName: '法律论证结构标注指南',
    guideVersion: 'v1.2',
    submittedCount: 1,
  },
]

const studentItems: HomeworkSummary[] = [
  { ...teacherItems[0], submitted: false, score: null },
  { ...teacherItems[1], submitted: true, score: 0.3333 },
]

async function mountView(permissions: string[]) {
  pinia = createPinia()
  setActivePinia(pinia)
  const session = useSessionStore()
  session.accessToken = 'test-token'
  session.user = {
    id: 'U1',
    username: 'test_user',
    displayName: null,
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
      { path: '/homework/:homeworkId/do', name: 'homework-do', component: { template: '<div />' } },
      { path: '/homework/:homeworkId/result', name: 'homework-result', component: { template: '<div />' } },
      { path: '/homework/:homeworkId/stats', name: 'homework-stats', component: { template: '<div />' } },
    ],
  })
  await router.push('/homework')
  await router.isReady()
  wrapper = mount(HomeworkListView, { global: { plugins: [pinia, router] } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('HomeworkListView（014/015 教学模板）', () => {
  it('教师看到本人作业、提交人数、发布入口、参考答案与统计入口，不显示删除', async () => {
    mockLoadList.mockResolvedValue(teacherItems)
    const w = await mountView(['teacher'])

    expect(mockLoadList).toHaveBeenCalledWith('teacher', 'test-token')
    expect(w.findAll('.teaching-homework-card')).toHaveLength(2)
    expect(w.text()).toContain('共 2 份作业')
    expect(w.text()).toContain('命题标注作业')
    expect(w.text()).toContain('关系标注作业')
    expect(w.text()).toContain('2 人')
    expect(w.get('[data-testid="publish-homework-link"]').attributes('href')).toBe('/homework/new')
    const firstCard = w.get('[data-homework-id="hw-element-1"]')
    expect(firstCard.find('[data-testid="view-reference"]').exists()).toBe(true)
    expect(firstCard.find('[data-testid="view-stats"]').exists()).toBe(true)
    expect(w.text()).not.toContain('删除')
  })

  it('学生看到未做/已完成状态并进入做作业或结果页', async () => {
    mockLoadList.mockResolvedValue(studentItems)
    const w = await mountView(['student'])

    expect(mockLoadList).toHaveBeenCalledWith('student', 'test-token')
    const unsubmitted = w.get('[data-homework-id="hw-element-1"]')
    expect(unsubmitted.text()).toContain('未做')
    expect(unsubmitted.find('[data-testid="do-homework"]').exists()).toBe(true)
    const submitted = w.get('[data-homework-id="hw-relation-1"]')
    expect(submitted.text()).toContain('已完成')
    expect(submitted.text()).toContain('33.3%')
    expect(submitted.find('[data-testid="view-result"]').exists()).toBe(true)
    expect(w.find('[data-testid="publish-homework-link"]').exists()).toBe(false)
  })

  it('服务端加载失败显示错误与重试，重试成功后展示列表', async () => {
    mockLoadList
      .mockRejectedValueOnce(new Error('作业服务暂不可用'))
      .mockResolvedValueOnce(teacherItems)
    const w = await mountView(['teacher'])
    expect(w.text()).toContain('作业加载失败')
    expect(w.text()).toContain('作业服务暂不可用')

    await w.findAll('button').find((button) => button.text().includes('重新加载'))!.trigger('click')
    await flushPromises()
    expect(w.findAll('.teaching-homework-card')).toHaveLength(2)
  })

  it('教师无作业或身份不具备教学权限时显示明确空态/错误态', async () => {
    mockLoadList.mockResolvedValue([])
    const empty = await mountView(['teacher'])
    expect(empty.text()).toContain('还没有发布作业')

    mockLoadList.mockClear()
    const invalid = await mountView([])
    expect(invalid.text()).toContain('当前身份无法使用教学作业')
    expect(mockLoadList).not.toHaveBeenCalled()
  })
})

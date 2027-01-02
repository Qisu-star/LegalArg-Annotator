import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HomeworkStatsView from './HomeworkStatsView.vue'
import type { HomeworkStats } from '@/domain/teaching'
import { loadHomeworkStats } from '@/api/teaching'
import { useSessionStore } from '@/stores/session'

vi.mock('@/api/teaching', () => ({ loadHomeworkStats: vi.fn() }))
const mockLoadStats = vi.mocked(loadHomeworkStats)

let wrapper: VueWrapper | null = null
let router: Router
let pinia: Pinia

async function mountView(permissions: string[]) {
  pinia = createPinia()
  setActivePinia(pinia)
  const session = useSessionStore()
  session.accessToken = 'test-token'
  session.user = {
    id: 'U3',
    username: 'test_user',
    displayName: null,
    accountType: 'normal',
    permissions: permissions as never,
  }
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/homework', name: 'homework', component: { template: '<div />' } },
      { path: '/homework/:homeworkId', name: 'homework-detail', component: { template: '<div />' } },
      { path: '/homework/:homeworkId/stats', name: 'homework-stats', component: { template: '<div />' } },
    ],
  })
  await router.push('/homework/hw-element-1/stats')
  await router.isReady()
  wrapper = mount(HomeworkStatsView, {
    props: { homeworkId: 'hw-element-1' },
    global: { plugins: [pinia, router] },
  })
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

describe('HomeworkStatsView（016 统计模板）', () => {
  it('展示提交人数与平均正确率，不展示学生明细', async () => {
    const stats: HomeworkStats = {
      homeworkId: 'hw-element-1',
      title: '违约责任要素标注练习',
      type: 'element',
      submittedCount: 3,
      averageScore: 0.75,
    }
    mockLoadStats.mockResolvedValue(stats)
    const w = await mountView(['teacher'])
    expect(mockLoadStats).toHaveBeenCalledWith('hw-element-1', 'test-token')
    expect(w.get('[data-testid="stats-submitted-count"]').text()).toContain('3')
    expect(w.get('[data-testid="stats-average-score"]').text()).toContain('75%')
    expect(w.text()).toContain('不展示学生身份')
    expect(w.find('table').exists()).toBe(false)
    expect(w.text()).not.toContain('刘同学')
  })

  it('无提交时提交人数为 0 且显示“暂无提交”，不显示为 0% 或 100%', async () => {
    mockLoadStats.mockResolvedValue({
      homeworkId: 'hw-empty',
      title: '合同解释命题练习',
      type: 'element',
      submittedCount: 0,
      averageScore: null,
    })
    const w = await mountView(['teacher'])
    expect(w.get('[data-testid="stats-submitted-count"]').text()).toContain('0')
    expect(w.get('[data-testid="stats-average-score"]').text()).toBe('暂无提交')
    expect(w.text()).toContain('暂无提交')
    expect(w.text()).not.toContain('0%')
    expect(w.text()).not.toContain('100%')
    expect(w.find('table').exists()).toBe(false)
  })

  it('加载失败显示错误与重试，学生身份不能查看统计', async () => {
    mockLoadStats
      .mockRejectedValueOnce(new Error('统计服务暂不可用'))
      .mockResolvedValueOnce({
        homeworkId: 'hw-element-1',
        title: '违约责任要素标注练习',
        type: 'element',
        submittedCount: 1,
        averageScore: 1,
      })
    const w = await mountView(['teacher'])
    expect(w.text()).toContain('统计加载失败')
    expect(w.text()).toContain('统计服务暂不可用')
    await w.findAll('button').find((button) => button.text().includes('重新加载'))!.trigger('click')
    await flushPromises()
    expect(w.get('[data-testid="stats-average-score"]').text()).toContain('100%')

    const student = await mountView(['student'])
    expect(student.text()).toContain('当前身份不能查看作业统计')
  })
})

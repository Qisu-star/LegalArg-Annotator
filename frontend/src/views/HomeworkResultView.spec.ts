import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HomeworkResultView from './HomeworkResultView.vue'
import type { HomeworkDetail, HomeworkResult } from '@/domain/teaching'
import {
  loadHomeworkDetail,
  loadHomeworkResult,
  RELATION_REFERENCE_ANSWER,
  RELATION_STUDENT_ANSWER,
  TEACHING_DOCUMENT,
} from '@/mocks/teaching'
import { useSessionStore } from '@/stores/session'

vi.mock('@/mocks/teaching', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/mocks/teaching')>()
  return {
    ...actual,
    loadHomeworkResult: vi.fn(actual.loadHomeworkResult),
    loadHomeworkDetail: vi.fn(actual.loadHomeworkDetail),
  }
})

const mockResult = vi.mocked(loadHomeworkResult)
const mockDetail = vi.mocked(loadHomeworkDetail)

let wrapper: VueWrapper | null = null
let router: Router
let pinia: Pinia

const relationResult: HomeworkResult = {
  homeworkId: 'hw-relation-1',
  type: 'relation',
  score: 0.3333,
  submittedAt: '2026-12-30 16:05',
  referenceAnswer: RELATION_REFERENCE_ANSWER,
  studentAnswer: RELATION_STUDENT_ANSWER,
}

const relationDetail: HomeworkDetail = {
  id: 'hw-relation-1',
  title: '违约责任关系标注练习',
  type: 'relation',
  status: 'published',
  createdAt: '2026-12-30 10:25',
  guide: { id: 'guide-v12', name: '法律论证结构标注指南', version: 'v1.2' },
  document: TEACHING_DOCUMENT,
  elements: RELATION_REFERENCE_ANSWER.elements,
  submitted: true,
}

async function mountView(permissions: string[]) {
  pinia = createPinia()
  setActivePinia(pinia)
  const session = useSessionStore()
  session.accessToken = 'test-token'
  session.user = {
    id: 'U2',
    username: 'test_student',
    displayName: '刘同学',
    accountType: 'normal',
    permissions: permissions as never,
  }
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/homework', name: 'homework', component: { template: '<div />' } },
      { path: '/homework/:homeworkId/result', name: 'homework-result', component: { template: '<div />' } },
    ],
  })
  await router.push('/homework/hw-relation-1/result')
  await router.isReady()
  wrapper = mount(HomeworkResultView, {
    props: { homeworkId: 'hw-relation-1' },
    global: { plugins: [pinia, router] },
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  mockResult.mockResolvedValue(relationResult)
  mockDetail.mockResolvedValue(relationDetail)
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('HomeworkResultView（015 结果对比模板）', () => {
  it('展示正确率、参考答案/本人作答与差异，结果页只读', async () => {
    const w = await mountView(['student'])
    expect(mockResult).toHaveBeenCalledWith('hw-relation-1')
    expect(mockDetail).toHaveBeenCalledWith('hw-relation-1', 'student')
    expect(w.text()).toContain('33.3%')
    expect(w.text()).toContain('参考答案')
    expect(w.text()).toContain('我的作答')
    expect(w.text()).toContain('S(P3, P2)')
    expect(w.text()).toContain('缺失')
    expect(w.text()).toContain('多出')
    expect(w.text()).toContain('作答不可修改')
    expect(w.find('[data-testid="remove-relation"]').exists()).toBe(false)
    expect(w.find('[data-testid="submit-homework"]').exists()).toBe(false)
  })

  it('未提交或加载失败时显示错误与重试，不泄露参考答案', async () => {
    mockResult.mockRejectedValueOnce(new Error('尚未提交这份作业，暂时看不到参考答案'))
    const w = await mountView(['student'])
    expect(w.text()).toContain('结果加载失败')
    expect(w.text()).toContain('尚未提交这份作业')
    expect(w.text()).not.toContain('S(P3, P2)')
  })

  it('教师身份不能查看学生结果页', async () => {
    const w = await mountView(['teacher'])
    expect(w.text()).toContain('当前身份不能查看学生结果')
    expect(mockResult).not.toHaveBeenCalled()
  })
})

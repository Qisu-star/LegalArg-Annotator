import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HomeworkDetailView from './HomeworkDetailView.vue'
import type { HomeworkDetail } from '@/domain/teaching'
import {
  ELEMENT_REFERENCE_ANSWER,
  loadHomeworkDetail,
  RELATION_ELEMENTS,
  RELATION_REFERENCE_ANSWER,
  TEACHING_DOCUMENT,
} from '@/mocks/teaching'
import { useSessionStore } from '@/stores/session'

vi.mock('@/mocks/teaching', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/mocks/teaching')>()
  return { ...actual, loadHomeworkDetail: vi.fn(actual.loadHomeworkDetail) }
})
const mockDetail = vi.mocked(loadHomeworkDetail)

let wrapper: VueWrapper | null = null
let router: Router
let pinia: Pinia

const baseDetail: HomeworkDetail = {
  id: 'hw-relation-1',
  title: '违约责任关系标注练习',
  type: 'relation',
  status: 'published',
  createdAt: '2026-12-30 10:25',
  guide: { id: 'guide-v12', name: '法律论证结构标注指南', version: 'v1.2' },
  document: TEACHING_DOCUMENT,
  referenceAnswer: RELATION_REFERENCE_ANSWER,
  elements: RELATION_ELEMENTS,
}

async function mountView(homeworkId: string, permissions: string[]) {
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
      { path: '/homework', name: 'homework', component: { template: '<div />' } },
      { path: '/homework/:homeworkId', name: 'homework-detail', component: { template: '<div />' } },
      { path: '/homework/:homeworkId/stats', name: 'homework-stats', component: { template: '<div />' } },
    ],
  })
  await router.push(`/homework/${homeworkId}`)
  await router.isReady()
  wrapper = mount(HomeworkDetailView, { props: { homeworkId }, global: { plugins: [pinia, router] } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  mockDetail.mockResolvedValue(baseDetail)
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('HomeworkDetailView（014 教师参考答案模板）', () => {
  it('教师查看关系参考答案与固定要素，页面只读', async () => {
    const w = await mountView('hw-relation-1', ['teacher'])
    expect(mockDetail).toHaveBeenCalledWith('hw-relation-1', 'teacher')
    expect(w.text()).toContain('违约责任关系标注练习')
    expect(w.text()).toContain('参考答案（只读）')
    expect(w.text()).toContain('S(P3, P2)')
    expect(w.text()).toContain('可用要素（只读，3）')
    expect(w.find('[data-testid="add-relation"]').exists()).toBe(false)
    expect(w.find('[data-testid="remove-relation"]').exists()).toBe(false)
    expect(w.find('[data-testid="add-element"]').exists()).toBe(false)
  })

  it('命题参考答案只读展示，学生身份不能进入教师参考答案页', async () => {
    mockDetail.mockResolvedValueOnce({
      ...baseDetail,
      id: 'hw-element-1',
      title: '违约责任要素标注练习',
      type: 'element',
      referenceAnswer: ELEMENT_REFERENCE_ANSWER,
      elements: undefined,
    })
    const w = await mountView('hw-element-1', ['teacher'])
    expect(w.text()).toContain('P1')
    expect(w.text()).toContain('GM-L')
    expect(w.find('[data-testid="add-element"]').exists()).toBe(false)

    const student = await mountView('hw-relation-1', ['student'])
    expect(student.text()).toContain('当前身份不能查看教师参考答案')
  })
})

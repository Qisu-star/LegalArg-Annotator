import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HomeworkDoView from './HomeworkDoView.vue'
import type { HomeworkDetail, HomeworkResult } from '@/domain/teaching'
import { loadHomeworkDetail, submitHomework } from '@/api/teaching'
import { TEACHING_DOCUMENT, RELATION_ELEMENTS } from '@/mocks/teaching'
import { useSessionStore } from '@/stores/session'

vi.mock('@/api/teaching', () => ({
  loadHomeworkDetail: vi.fn(),
  submitHomework: vi.fn(),
}))

const mockLoadDetail = vi.mocked(loadHomeworkDetail)
const mockSubmit = vi.mocked(submitHomework)

let wrapper: VueWrapper | null = null
let router: Router
let pinia: Pinia

function elementDetail(overrides: Partial<HomeworkDetail> = {}): HomeworkDetail {
  return {
    id: 'hw-element-1',
    title: '违约责任要素标注练习',
    type: 'element',
    status: 'published',
    createdAt: '2026-12-30 10:20',
    guide: { id: 'guide-v12', name: '法律论证结构标注指南', version: 'v1.2' },
    document: TEACHING_DOCUMENT,
    submitted: false,
    ...overrides,
  }
}

function relationDetail(): HomeworkDetail {
  return elementDetail({
    id: 'hw-relation-1',
    title: '违约责任关系标注练习',
    type: 'relation',
    elements: RELATION_ELEMENTS,
  })
}

async function mountView(homeworkId: string, permissions: string[]) {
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
      { path: '/homework/:homeworkId/do', name: 'homework-do', component: { template: '<div />' } },
      { path: '/homework/:homeworkId/result', name: 'homework-result', component: { template: '<div />' } },
    ],
  })
  await router.push(`/homework/${homeworkId}/do`)
  await router.isReady()
  wrapper = mount(HomeworkDoView, { props: { homeworkId }, global: { plugins: [pinia, router] } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  mockLoadDetail.mockResolvedValue(elementDetail())
  mockSubmit.mockResolvedValue({
    homeworkId: 'hw-element-1',
    type: 'element',
    score: 0.3333,
    submittedAt: '2026-12-31 19:30',
    referenceAnswer: { elements: [], relations: [] },
    studentAnswer: { elements: [], relations: [] },
  } satisfies HomeworkResult)
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('HomeworkDoView（015 教学模板）', () => {
  it('学生添加命题要素后提交一次并进入结果页', async () => {
    const w = await mountView('hw-element-1', ['student'])
    await w.get('[data-segment-index="0"]').trigger('click')
    await w.get('[data-tag="GM"]').trigger('click')
    await w.get('[data-subtype="GM-L"]').trigger('click')
    await w.get('[data-testid="add-element"]').trigger('click')
    await w.get('[data-testid="submit-homework"]').trigger('click')
    await flushPromises()

    expect(mockSubmit).toHaveBeenCalledTimes(1)
    const [homeworkId, payload, token] = mockSubmit.mock.calls[0]
    expect(homeworkId).toBe('hw-element-1')
    expect(payload.requestId).toEqual(expect.any(String))
    expect(payload.requestId.length).toBeGreaterThan(0)
    expect(payload.answer.elements).toHaveLength(1)
    expect(payload.answer.relations).toEqual([])
    expect(token).toBe('test-token')
    expect(router.currentRoute.value.name).toBe('homework-result')
    expect(router.currentRoute.value.params.homeworkId).toBe('hw-element-1')
  })

  it('未形成有效要素/关系时阻止提交并保留页内错误提示', async () => {
    const w = await mountView('hw-element-1', ['student'])
    await w.get('[data-testid="submit-homework"]').trigger('click')
    expect(w.get('[data-testid="submit-error"]').text()).toContain('请至少标注一个要素')
    expect(mockSubmit).not.toHaveBeenCalled()
    expect(router.currentRoute.value.name).toBe('homework-do')

    mockLoadDetail.mockResolvedValueOnce(relationDetail())
    const relation = await mountView('hw-relation-1', ['student'])
    expect(relation.text()).toContain('可用要素（只读，3）')
    expect(relation.find('[data-testid="add-element"]').exists()).toBe(false)
    await relation.get('[data-testid="submit-homework"]').trigger('click')
    expect(relation.get('[data-testid="submit-error"]').text()).toContain('请至少建立一条关系')
  })

  it('教师身份不能进入学生做作业页，已提交作业显示不可重复作答', async () => {
    const teacher = await mountView('hw-element-1', ['teacher'])
    expect(teacher.text()).toContain('当前身份不能作答学生作业')

    mockLoadDetail.mockResolvedValueOnce(elementDetail({ submitted: true }))
    const submitted = await mountView('hw-element-1', ['student'])
    expect(submitted.text()).toContain('这份作业已经提交')
    expect(submitted.text()).toContain('查看结果')
  })
})

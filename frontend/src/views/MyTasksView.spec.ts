import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listMyTasks } from '@/api/tasks'
import type { MyTaskItem } from '@/api/tasks'
import MyTasksView from './MyTasksView.vue'

vi.mock('@/api/tasks', () => ({ listMyTasks: vi.fn() }))

const mockListMyTasks = vi.mocked(listMyTasks)

const tasks: MyTaskItem[] = [
  {
    id: 'T201',
    name: '网络服务合同违约金调减争议',
    creator: '陈一鸣',
    participants: '周予安、苏明、顾言、沈嘉',
    roles: ['创建者', '标注员'],
    status: 'in_progress',
    stageSummary: '切割标注 · 标注中',
    updatedAt: '2026-12-25T16:40:00',
    actions: [
      { key: 'annotate', label: '进入切割标注', enabled: true, stage: 'cutting', docId: 'D201' },
      { key: 'result', label: '查看结果', enabled: false, reason: '任务尚未完成' },
    ],
  },
  {
    id: 'T202',
    name: '物业收益归属与业主共有权',
    creator: '周予安',
    participants: '陈一鸣、沈嘉、顾言',
    roles: ['裁定者'],
    status: 'in_progress',
    stageSummary: '要素标注 · 待裁定',
    updatedAt: '2026-12-25T14:05:00',
    actions: [
      { key: 'adjudicate', label: '进入要素裁定', enabled: true, stage: 'element', docId: 'D202' },
      { key: 'comments', label: '查看批注', enabled: true, stage: 'element', docId: 'D202', adjudicationId: 'ADJ202' },
      { key: 'result', label: '查看结果', enabled: false, reason: '任务尚未完成' },
    ],
  },
  {
    id: 'T203',
    name: '房屋租赁合同解除权行使期限',
    creator: '周予安',
    participants: '陈一鸣、苏明、顾言',
    roles: ['标注员'],
    status: 'completed',
    stageSummary: '全部文书已完成 · 结果已冻结',
    updatedAt: '2026-12-24T18:20:00',
    actions: [
      { key: 'result', label: '查看结果', enabled: true },
      { key: 'export', label: '导出数据', enabled: true },
    ],
  },
  {
    id: 'T204',
    name: '侵权责任因果关系论证练习',
    creator: '苏明',
    participants: '陈一鸣、周予安、顾言、沈嘉',
    roles: ['标注员'],
    status: 'in_progress',
    stageSummary: '切割标注 · 标注中',
    updatedAt: '2026-12-25T11:30:00',
    actions: [
      { key: 'annotate', label: '进入切割标注', enabled: true },
      { key: 'result', label: '查看结果', enabled: false, reason: '任务尚未完成' },
    ],
  },
]

let wrapper: VueWrapper | null = null
let router: Router

beforeEach(() => {
  setActivePinia(createPinia())
  mockListMyTasks.mockImplementation(async (_token, query = {}) => {
    const keyword = (query.q ?? '').trim().toLowerCase()
    const matched = keyword ? tasks.filter((task) => task.name.toLowerCase().includes(keyword)) : tasks
    const page = query.page ?? 1
    const pageSize = query.pageSize ?? 20
    return {
      items: matched.slice((page - 1) * pageSize, page * pageSize),
      total: matched.length,
      page,
      pageSize,
    }
  })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.clearAllMocks()
})

async function mountView() {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/tasks/new', name: 'task-create', component: { template: '<div />' } },
      { path: '/my-tasks/:taskId/cutting/:docId', name: 'cutting-workbench', component: { template: '<div />' } },
      { path: '/my-tasks/:taskId/element/:docId', name: 'element-workbench', component: { template: '<div />' } },
      { path: '/my-tasks/:taskId/relation/:docId', name: 'relation-workbench', component: { template: '<div />' } },
      {
        path: '/my-tasks/:taskId/adjudicate/:stage/:docId',
        name: 'adjudication-workbench',
        component: { template: '<div />' },
      },
      {
        path: '/my-tasks/:taskId/comments/:adjudicationId',
        name: 'adjudication-comments',
        component: { template: '<div />' },
      },
      { path: '/my-tasks/:taskId/result', name: 'task-result', component: { template: '<div />' } },
    ],
  })
  await router.push('/')
  await router.isReady()
  return mount(MyTasksView, { global: { plugins: [router] } })
}

describe('MyTasksView（Spec 005 页面接线）', () => {
  it('展示我的角色、阶段与可解释的入口置灰，并支持任务名称筛选', async () => {
    wrapper = await mountView()
    await flushPromises()

    expect(wrapper.findAll('.task-card')).toHaveLength(4)
    expect(wrapper.text()).toContain('网络服务合同违约金调减争议')
    const firstCard = wrapper.findAll('.task-card')[0]
    expect(firstCard.text()).toContain('创建者')
    expect(firstCard.text()).toContain('切割标注')
    const disabledResult = firstCard.get('[data-action="result"]')
    expect(disabledResult.attributes('disabled')).toBeDefined()
    expect(firstCard.text()).toContain('任务尚未完成')
    expect(wrapper.text()).not.toContain('删除任务')

    await wrapper.get('#my-tasks-search').setValue('物业')
    await flushPromises()
    expect(wrapper.findAll('.task-card')).toHaveLength(1)
    expect(wrapper.get('.task-card').text()).toContain('物业收益归属与业主共有权')

    await wrapper.get('#my-tasks-search').setValue('不存在的任务')
    await flushPromises()
    expect(wrapper.findAll('.task-card')).toHaveLength(0)
    expect(wrapper.text()).toContain('没有匹配的任务')
  })

  it('加载失败时显示错误与重试，不误显示为空列表', async () => {
    mockListMyTasks.mockRejectedValueOnce(new Error('网络异常'))
    wrapper = await mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('任务加载失败')
    expect(wrapper.text()).toContain('网络异常')
    expect(wrapper.text()).not.toContain('暂时没有参与的任务')
  })

  it('请求服务端筛选并展示总数', async () => {
    wrapper = await mountView()
    await flushPromises()

    expect(mockListMyTasks).toHaveBeenCalledWith(null, { q: undefined, page: 1, pageSize: 5 })
    expect(wrapper.text()).toContain('共 4 项任务')
  })

  it('点击可用的切割标注入口会进入对应任务与文书的工作台', async () => {
    wrapper = await mountView()
    await flushPromises()

    await wrapper.get('.task-card [data-action="annotate"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('cutting-workbench')
    expect(router.currentRoute.value.params).toMatchObject({ taskId: 'T201', docId: 'D201' })
  })

  it('裁定与批注入口分别进入裁定工作台和批注页，结果与导出入口进入结果页', async () => {
    wrapper = await mountView()
    await flushPromises()

    await wrapper.findAll('.task-card')[1].get('[data-action="adjudicate"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('adjudication-workbench')
    expect(router.currentRoute.value.params).toMatchObject({
      taskId: 'T202',
      stage: 'element',
      docId: 'D202',
    })

    await wrapper.findAll('.task-card')[1].get('[data-action="comments"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('adjudication-comments')
    expect(router.currentRoute.value.params).toMatchObject({
      taskId: 'T202',
      adjudicationId: 'ADJ202',
    })
    expect(router.currentRoute.value.query).toMatchObject({ stage: 'element', docId: 'D202' })

    await wrapper.findAll('.task-card')[2].get('[data-action="result"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('task-result')
    expect(router.currentRoute.value.params).toMatchObject({ taskId: 'T203' })
    expect(router.currentRoute.value.query.export).toBeUndefined()

    await wrapper.findAll('.task-card')[2].get('[data-action="export"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('task-result')
    expect(router.currentRoute.value.query.export).toBe('1')
  })

  it('标注入口按 element/relation 阶段进入对应工作台', async () => {
    mockListMyTasks.mockImplementationOnce(async () => ({
      items: [
        {
          ...tasks[3],
          actions: [
            { key: 'annotate', label: '进入要素标注', enabled: true, stage: 'element', docId: 'D204' },
            { key: 'annotate', label: '进入关系标注', enabled: true, stage: 'relation', docId: 'D205' },
          ],
        },
      ],
      total: 1,
      page: 1,
      pageSize: 5,
    }))
    wrapper = await mountView()
    await flushPromises()
    await wrapper.get('.task-card [data-stage="element"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('element-workbench')
    expect(router.currentRoute.value.params).toMatchObject({ taskId: 'T204', docId: 'D204' })

    await wrapper.get('.task-card [data-stage="relation"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('relation-workbench')
    expect(router.currentRoute.value.params).toMatchObject({ taskId: 'T204', docId: 'D205' })
  })

  it('可用入口缺少目标信息时给出明确提示且不误导航', async () => {
    mockListMyTasks.mockImplementationOnce(async () => ({
      items: [
        {
          ...tasks[0],
          actions: [{ key: 'adjudicate', label: '暂未开放的入口', enabled: true }],
        },
      ],
      total: 1,
      page: 1,
      pageSize: 5,
    }))
    wrapper = await mountView()
    await flushPromises()
    await wrapper.get('.task-card [data-action="adjudicate"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('home')
    expect(wrapper.get('.stage-alert.is-warning').text()).toContain('“暂未开放的入口”暂未开放')
  })
})

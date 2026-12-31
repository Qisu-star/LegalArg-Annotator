import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listManagedTasks } from '@/api/tasks'
import type { ManagedTaskItem } from '@/api/tasks'
import TaskManagementView from './TaskManagementView.vue'

vi.mock('@/api/tasks', () => ({ listManagedTasks: vi.fn() }))

const mockListManagedTasks = vi.mocked(listManagedTasks)

const tasks: ManagedTaskItem[] = [
  {
    id: 'T301',
    name: '网络服务合同违约金调减争议',
    creator: '陈一鸣',
    annotators: ['周予安', '苏明'],
    adjudicator: '顾言',
    expert: '沈嘉',
    status: 'in_progress',
    createdAt: '2026-12-24T14:20:00',
    exports: [],
  },
  {
    id: 'T302',
    name: '房屋租赁合同解除权行使期限',
    creator: '周予安',
    annotators: ['陈一鸣', '苏明'],
    adjudicator: '顾言',
    expert: null,
    status: 'completed',
    createdAt: '2026-12-22T09:35:00',
    exports: [
      { format: 'XLSX', status: 'completed', createdAt: '2026-12-24T18:25:00' },
      { format: 'PNG', status: 'completed', createdAt: '2026-12-24T18:30:00' },
    ],
  },
  {
    id: 'T303',
    name: '物业收益归属与业主共有权',
    creator: '陈一鸣',
    annotators: ['周予安', '沈嘉'],
    adjudicator: '顾言',
    expert: null,
    status: 'in_progress',
    createdAt: '2026-12-23T11:10:00',
    exports: [],
  },
  {
    id: 'T304',
    name: '侵权责任因果关系论证练习',
    creator: '苏明',
    annotators: ['陈一鸣', '周予安'],
    adjudicator: '顾言',
    expert: '沈嘉',
    status: 'completed',
    createdAt: '2026-12-21T16:45:00',
    exports: [{ format: 'JSON', status: 'completed', createdAt: '2026-12-24T10:05:00' }],
  },
  {
    id: 'T305',
    name: '消费者格式条款提示义务争议',
    creator: '周予安',
    annotators: ['陈一鸣', '苏明'],
    adjudicator: '顾言',
    expert: null,
    status: 'in_progress',
    createdAt: '2026-12-25T09:50:00',
    exports: [],
  },
]

let wrapper: VueWrapper | null = null

beforeEach(() => {
  setActivePinia(createPinia())
  mockListManagedTasks.mockImplementation(async (_token, query = {}) => {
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

describe('TaskManagementView（Spec 005 管理员页面接线）', () => {
  it('只展示任务元数据与导出摘要，不提供删除、内容查看或结果导出入口', async () => {
    wrapper = mount(TaskManagementView)
    await flushPromises()

    expect(wrapper.findAll('tbody tr')).toHaveLength(5)
    expect(wrapper.get('table').attributes('aria-label')).toBe('全部任务元数据')
    expect(wrapper.text()).toContain('XLSX · 已完成')
    expect(wrapper.text()).toContain('暂无导出')
    expect(wrapper.text()).not.toContain('删除任务')
    expect(wrapper.text()).not.toContain('下载导出')
    expect(wrapper.findAll('button').filter((button) => /删除|下载|导出结果/.test(button.text()))).toHaveLength(0)
  })

  it('按任务名称筛选并显示分页信息', async () => {
    wrapper = mount(TaskManagementView)
    await flushPromises()

    await wrapper.get('#admin-task-search').setValue('房屋租赁')
    await flushPromises()
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.get('tbody tr').text()).toContain('房屋租赁合同解除权行使期限')
    expect(wrapper.text()).toContain('第 1 / 1 页')

    await wrapper.get('#admin-task-search').setValue('不存在的任务')
    await flushPromises()
    expect(wrapper.findAll('tbody tr')).toHaveLength(0)
    expect(wrapper.text()).toContain('没有匹配的任务')
  })

  it('加载失败时显示错误与重试，不误显示为空列表', async () => {
    mockListManagedTasks.mockRejectedValueOnce(new Error('网络异常'))
    wrapper = mount(TaskManagementView)
    await flushPromises()

    expect(wrapper.text()).toContain('任务管理加载失败')
    expect(wrapper.text()).toContain('网络异常')
    expect(wrapper.text()).not.toContain('暂无任务')
  })
})

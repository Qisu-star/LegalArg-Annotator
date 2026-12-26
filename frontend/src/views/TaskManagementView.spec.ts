import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import TaskManagementView from './TaskManagementView.vue'
import { resetWorkspaceMock } from '@/mocks/workspace'

let wrapper: VueWrapper | null = null

beforeEach(() => {
  resetWorkspaceMock()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('TaskManagementView（Spec 005 管理员 UI 模板）', () => {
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
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.get('tbody tr').text()).toContain('房屋租赁合同解除权行使期限')
    expect(wrapper.text()).toContain('第 1 / 1 页')

    await wrapper.get('#admin-task-search').setValue('不存在的任务')
    expect(wrapper.findAll('tbody tr')).toHaveLength(0)
    expect(wrapper.text()).toContain('没有匹配的任务')
  })
})

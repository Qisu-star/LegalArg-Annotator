import { flushPromises, mount, RouterLinkStub, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MyTasksView from './MyTasksView.vue'
import { resetWorkspaceMock, workspaceMock } from '@/mocks/workspace'

let wrapper: VueWrapper | null = null

beforeEach(() => {
  vi.restoreAllMocks()
  resetWorkspaceMock()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

function mountView() {
  return mount(MyTasksView, { global: { stubs: { RouterLink: RouterLinkStub } } })
}

describe('MyTasksView（Spec 005 UI 模板）', () => {
  it('展示我的角色、阶段与可解释的入口置灰，并支持任务名称筛选', async () => {
    wrapper = mountView()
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
    expect(wrapper.findAll('.task-card')).toHaveLength(1)
    expect(wrapper.get('.task-card').text()).toContain('物业收益归属与业主共有权')

    await wrapper.get('#my-tasks-search').setValue('不存在的任务')
    expect(wrapper.findAll('.task-card')).toHaveLength(0)
    expect(wrapper.text()).toContain('没有匹配的任务')
  })

  it('加载失败时显示错误与重试，不误显示为空列表', async () => {
    vi.spyOn(workspaceMock, 'listMyTasks').mockRejectedValueOnce(new Error('网络异常'))
    wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('任务加载失败')
    expect(wrapper.text()).toContain('网络异常')
    expect(wrapper.text()).not.toContain('暂时没有参与的任务')
  })
})

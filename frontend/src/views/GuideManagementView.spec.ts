import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import GuideManagementView from './GuideManagementView.vue'
import { DEMO_PASSWORD, resetMockAuthState } from '@/api/mockAuth'
import { useSessionStore } from '@/stores/session'
import { resetWorkspaceMock } from '@/mocks/workspace'

let wrapper: VueWrapper | null = null

beforeEach(() => {
  resetMockAuthState()
  resetWorkspaceMock()
  setActivePinia(createPinia())
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

async function loginAs(username: string) {
  await useSessionStore().login(username, DEMO_PASSWORD)
}

describe('GuideManagementView（Spec 003 UI 模板）', () => {
  it('登录用户查看指南列表与全文/标签详情，不提供下载、编辑或删除入口', async () => {
    await loginAs('user01')
    wrapper = mount(GuideManagementView)
    await flushPromises()

    expect(wrapper.findAll('.guide-list-item')).toHaveLength(3)
    expect(wrapper.get('.guide-detail').text()).toContain('法律论证结构标注指南')
    expect(wrapper.get('.guide-detail').text()).toContain('指南全文')
    expect(wrapper.get('.guide-detail').text()).toContain('已使用 · 只读')
    expect(wrapper.text()).not.toContain('导入指南')
    expect(wrapper.findAll('button').filter((button) => /删除|编辑|下载/.test(button.text()))).toHaveLength(0)

    await wrapper.findAll('.guide-list-item')[1].trigger('click')
    expect(wrapper.get('.guide-detail').text()).toContain('裁判文书说理要素标签手册')
    expect(wrapper.get('.guide-detail').text()).toContain('未使用')
  })

  it('管理员可以提取标签体系并发布新指南，新指南进入列表与详情', async () => {
    await loginAs('admin')
    wrapper = mount(GuideManagementView, { attachTo: document.body })
    await flushPromises()

    await wrapper.findAll('button').find((button) => button.text().includes('导入指南'))!.trigger('click')
    const form = wrapper.get('.guide-import')
    const textInputs = form.findAll('input[type="text"]')
    await textInputs[0].setValue('课堂练习指南')
    await textInputs[1].setValue('v1.0')
    const textareas = form.findAll('textarea')
    await textareas[0].setValue('本指南说明关系标注与命题标注的基本口径。')
    await form.findAll('button').find((button) => button.text().includes('提取标签体系'))!.trigger('click')
    await flushPromises()
    expect((textareas[1].element as HTMLTextAreaElement).value).toContain('支持（S）')

    await form.findAll('button').find((button) => button.text().includes('确认发布'))!.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('已发布《课堂练习指南》v1.0。')
    expect(wrapper.findAll('.guide-list-item')).toHaveLength(4)
    expect(wrapper.get('.guide-detail').text()).toContain('课堂练习指南')
  })
})

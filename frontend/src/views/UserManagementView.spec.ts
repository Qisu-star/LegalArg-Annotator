import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import UserManagementView from './UserManagementView.vue'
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

describe('UserManagementView（Spec 002 UI 模板）', () => {
  it('管理员查看用户，编辑权限位时学生与教师/专家互斥并保存', async () => {
    wrapper = mount(UserManagementView)
    await flushPromises()

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(6)
    expect(rows.find((row) => row.text().includes('平台管理员'))?.get('button').attributes('disabled')).toBeDefined()

    const userRow = rows.find((row) => row.text().includes('陈一鸣'))!
    await userRow.get('button').trigger('click')
    expect(wrapper.find('.stage-editor').exists()).toBe(true)

    await wrapper.get('[data-permission="teacher"]').setValue(true)
    await wrapper.get('[data-permission="expert"]').setValue(true)
    expect((wrapper.get('[data-permission="teacher"]').element as HTMLInputElement).checked).toBe(true)
    expect((wrapper.get('[data-permission="expert"]').element as HTMLInputElement).checked).toBe(true)

    await wrapper.get('[data-permission="student"]').setValue(true)
    expect((wrapper.get('[data-permission="student"]').element as HTMLInputElement).checked).toBe(true)
    expect((wrapper.get('[data-permission="teacher"]').element as HTMLInputElement).checked).toBe(false)
    expect((wrapper.get('[data-permission="expert"]').element as HTMLInputElement).checked).toBe(false)

    await wrapper.findAll('button').find((button) => button.text().includes('保存权限'))!.trigger('click')
    await flushPromises()

    expect(wrapper.find('.stage-editor').exists()).toBe(false)
    expect(wrapper.get('[role="status"]').text()).toContain('已保存')
    const updatedRow = wrapper.findAll('tbody tr').find((row) => row.text().includes('陈一鸣'))!
    expect(updatedRow.text()).toContain('学生')
  })

  it('管理员账号不可编辑权限位', async () => {
    wrapper = mount(UserManagementView)
    await flushPromises()

    const adminRow = wrapper.findAll('tbody tr').find((row) => row.text().includes('平台管理员'))!
    expect(adminRow.text()).toContain('不可编辑')
    expect(adminRow.get('button').attributes('disabled')).toBeDefined()
    await adminRow.get('button').trigger('click')
    expect(wrapper.find('.stage-editor').exists()).toBe(false)
  })

  it('加载失败显示错误与重试，不显示空用户列表', async () => {
    vi.spyOn(workspaceMock, 'listUsers').mockRejectedValueOnce(new Error('服务暂不可用'))
    wrapper = mount(UserManagementView)
    await flushPromises()

    expect(wrapper.text()).toContain('用户列表加载失败')
    expect(wrapper.text()).toContain('服务暂不可用')
    expect(wrapper.findAll('tbody tr')).toHaveLength(0)
  })
})

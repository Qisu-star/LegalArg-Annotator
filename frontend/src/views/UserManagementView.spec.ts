import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import UserManagementView from './UserManagementView.vue'
import * as usersApi from '@/api/users'
import type { AdminUserSummary } from '@/api/users'

vi.mock('@/api/users', () => ({
  listUsers: vi.fn(),
  updateUserTags: vi.fn(),
}))

const seedUsers: AdminUserSummary[] = [
  { id: '01J0000000000000000000000001', username: 'user01', displayName: '陈一鸣', accountType: 'normal', permissions: [], createdAt: '2026-12-20T09:10:00' },
  { id: '01J0000000000000000000000002', username: 'teacher01', displayName: '周予安', accountType: 'normal', permissions: ['teacher'], createdAt: '2026-12-20T09:12:00' },
  { id: '01J0000000000000000000000006', username: 'admin', displayName: '平台管理员', accountType: 'admin', permissions: [], createdAt: '2026-12-19T18:00:00' },
]

let wrapper: VueWrapper | null = null

beforeEach(() => {
  setActivePinia(createPinia())
  vi.mocked(usersApi.listUsers).mockReset()
  vi.mocked(usersApi.listUsers).mockResolvedValue([...seedUsers])
  vi.mocked(usersApi.updateUserTags).mockReset()
  vi.mocked(usersApi.updateUserTags).mockResolvedValue({ ...seedUsers[0] })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('UserManagementView（Spec 002 接线）', () => {
  it('加载并显示用户列表，管理员账号不可编辑', async () => {
    wrapper = mount(UserManagementView)
    await flushPromises()

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(3)
    const adminRow = rows.find((row) => row.text().includes('平台管理员'))!
    expect(adminRow.get('button').attributes('disabled')).toBeDefined()
  })

  it('编辑权限位时学生与教师/专家互斥并保存', async () => {
    wrapper = mount(UserManagementView)
    await flushPromises()

    const userRow = wrapper.findAll('tbody tr').find((row) => row.text().includes('陈一鸣'))!
    await userRow.get('button').trigger('click')
    expect(wrapper.find('.stage-editor').exists()).toBe(true)

    await wrapper.get('[data-permission="teacher"]').setValue(true)
    await wrapper.get('[data-permission="expert"]').setValue(true)
    expect((wrapper.get('[data-permission="teacher"]').element as HTMLInputElement).checked).toBe(true)

    await wrapper.get('[data-permission="student"]').setValue(true)
    expect((wrapper.get('[data-permission="student"]').element as HTMLInputElement).checked).toBe(true)
    expect((wrapper.get('[data-permission="teacher"]').element as HTMLInputElement).checked).toBe(false)

    await wrapper.findAll('button').find((button) => button.text().includes('保存权限'))!.trigger('click')
    await flushPromises()

    expect(wrapper.find('.stage-editor').exists()).toBe(false)
    expect(wrapper.get('[role="status"]').text()).toContain('已保存')
    expect(usersApi.updateUserTags).toHaveBeenCalled()
  })

  it('加载失败显示错误与重试', async () => {
    vi.mocked(usersApi.listUsers).mockRejectedValueOnce(new Error('服务暂不可用'))
    wrapper = mount(UserManagementView)
    await flushPromises()

    expect(wrapper.text()).toContain('用户列表加载失败')
    expect(wrapper.text()).toContain('服务暂不可用')
    expect(wrapper.findAll('tbody tr')).toHaveLength(0)
  })

  it('加载中显示加载状态', async () => {
    vi.mocked(usersApi.listUsers).mockImplementation(() => new Promise(() => {}))
    wrapper = mount(UserManagementView)
    await flushPromises()

    expect(wrapper.text()).toContain('正在加载用户列表')
  })

  it('空结果显示空状态说明', async () => {
    vi.mocked(usersApi.listUsers).mockResolvedValue([])
    wrapper = mount(UserManagementView)
    await flushPromises()

    expect(wrapper.text()).toContain('暂无用户')
    expect(wrapper.findAll('tbody tr')).toHaveLength(0)
  })

  it('保存失败显示错误并保留用户原有权限位', async () => {
    vi.mocked(usersApi.updateUserTags).mockRejectedValueOnce(new Error('权限位组合非法'))
    wrapper = mount(UserManagementView)
    await flushPromises()

    const userRow = wrapper.findAll('tbody tr').find((row) => row.text().includes('陈一鸣'))!
    await userRow.get('button').trigger('click')
    await wrapper.get('[data-permission="teacher"]').setValue(true)
    await wrapper.findAll('button').find((button) => button.text().includes('保存权限'))!.trigger('click')
    await flushPromises()

    expect(wrapper.find('.stage-editor').exists()).toBe(true)
    expect(wrapper.text()).toContain('权限位组合非法')
    expect(wrapper.findAll('tbody tr').find((row) => row.text().includes('陈一鸣'))!.text()).toContain('普通用户')
  })
})

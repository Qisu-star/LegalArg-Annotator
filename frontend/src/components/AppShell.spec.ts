import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEMO_PASSWORD, resetMockAuthState } from '@/api/mockAuth'
import { createAppRouter } from '@/router'
import { useSessionStore } from '@/stores/session'
import App from '@/App.vue'

let pinia: Pinia
let router: Router
let wrapper: VueWrapper | null = null

beforeEach(async () => {
  resetMockAuthState()
  pinia = createPinia()
  setActivePinia(pinia)
  router = createAppRouter(createMemoryHistory())
  await router.push('/login')
  await router.isReady()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  localStorage.clear()
  sessionStorage.clear()
})

async function mountAppAfterLogin(id: string, path: string) {
  const session = useSessionStore()
  await session.login(id, DEMO_PASSWORD)
  await router.push(path)
  await flushPromises()
  wrapper = mount(App, { global: { plugins: [pinia, router] } })
  await flushPromises()
  return wrapper
}

describe('AppShell 账号区与角色导航（Spec 001 AC-05/AC-10）', () => {
  it('教师用户看到我的任务、指南列表、作业列表，并显示账号标签和退出菜单', async () => {
    const w = await mountAppAfterLogin('teacher01', '/my-tasks')

    expect(w.findAll('.nav-link').map((link) => link.text())).toEqual(['我的任务', '指南列表', '作业列表'])
    expect(w.get('.nav-link.is-active').text()).toBe('我的任务')
    expect(w.get('[data-testid="current-user"]').text()).toBe('teacher01')
    expect(w.findAll('[data-testid="role-tag"]').map((tag) => tag.text())).toEqual(['普通用户', '教师'])
    expect(w.find('[data-testid="logout"]').exists()).toBe(false)

    await w.get('[data-testid="account-trigger"]').trigger('click')
    expect(w.get('#account-menu').attributes('role')).toBe('menu')
    expect(w.get('[data-testid="logout"]').text()).toContain('退出登录')

    await w.get('[data-testid="logout"]').trigger('click')
    await flushPromises()

    expect(useSessionStore().isAuthenticated).toBe(false)
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/my-tasks')
    expect(localStorage.length).toBe(0)
  })

  it('管理员只看到任务管理、指南列表、用户管理，默认入口为任务管理', async () => {
    const w = await mountAppAfterLogin('admin', '/tasks')

    expect(w.findAll('.nav-link').map((link) => link.text())).toEqual(['任务管理', '指南列表', '用户管理'])
    expect(w.get('.nav-link.is-active').text()).toBe('任务管理')
    expect(w.findAll('[data-testid="role-tag"]').map((tag) => tag.text())).toEqual(['系统管理员'])

    await w.get('[data-testid="account-trigger"]').trigger('click')
    await w.get('[data-testid="logout"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/tasks')
  })

  it('越权访问被带回有权限页面并显示可见提示，关闭后提示消失', async () => {
    await useSessionStore().login('user01', DEMO_PASSWORD)
    await router.push('/tasks')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/my-tasks')
    expect(router.currentRoute.value.query.accessDenied).toBe('1')

    wrapper = mount(App, { global: { plugins: [pinia, router] } })
    await flushPromises()
    expect(wrapper.get('[data-testid="access-notice"]').text()).toContain('当前账号无权访问该页面')

    await wrapper.get('.notice-dismiss').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="access-notice"]').exists()).toBe(false)
    expect(router.currentRoute.value.query.accessDenied).toBeUndefined()
  })
})

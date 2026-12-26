import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createMemoryHistory, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authService } from '@/api/auth'
import { DEMO_PASSWORD, resetMockAuthState } from '@/api/mockAuth'
import type { AuthSession } from '@/api/types'
import { createAppRouter } from '@/router'
import { useSessionStore } from '@/stores/session'
import App from '@/App.vue'
import AuthView from './AuthView.vue'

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
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})

async function mountAt(path: string, mode: 'login' | 'register') {
  await router.push(path)
  await flushPromises()
  wrapper = mount(AuthView, {
    props: { mode },
    global: { plugins: [pinia, router] },
    attachTo: document.body,
  })
  return wrapper
}

async function fillAndSubmit(formWrapper: VueWrapper, username: string, password: string) {
  await formWrapper.get('#auth-username').setValue(username)
  await formWrapper.get('#auth-password').setValue(password)
  await formWrapper.get('form').trigger('submit')
  await flushPromises()
}

describe('AuthView 登录与注册（Spec 001 AC-01/02/03/04/09）', () => {
  it('正确凭据登录成功，跳转个人默认入口，凭据只在内存', async () => {
    const w = await mountAt('/login', 'login')
    await fillAndSubmit(w, 'teacher01', DEMO_PASSWORD)

    expect(router.currentRoute.value.path).toBe('/my-tasks')
    const session = useSessionStore()
    expect(session.isAuthenticated).toBe(true)
    expect(session.user?.id).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/)
    expect(session.user?.username).toBe('teacher01')
    expect(session.roleTags).toEqual(['普通用户', '教师'])
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })

  it('管理员登录后默认进入任务管理', async () => {
    const w = await mountAt('/login', 'login')
    await fillAndSubmit(w, 'admin', DEMO_PASSWORD)
    expect(router.currentRoute.value.path).toBe('/tasks')
  })

  it('凭据错误时只显示统一的错误提示，不透露账号是否存在', async () => {
    const w = await mountAt('/login', 'login')
    await fillAndSubmit(w, 'user01', 'wrong-password')

    expect(router.currentRoute.value.path).toBe('/login')
    expect(useSessionStore().isAuthenticated).toBe(false)
    expect(w.get('[data-testid="form-error"]').text()).toContain('用户名或密码错误')
    expect(w.text()).not.toContain('用户不存在')
  })

  it('空字段提交显示关联字段的错误并将焦点移到第一个错误字段', async () => {
    const w = await mountAt('/login', 'login')
    await w.get('form').trigger('submit')
    await nextTick()
    await flushPromises()

    const username = w.get('#auth-username')
    expect(username.attributes('aria-invalid')).toBe('true')
    expect(username.attributes('aria-describedby')).toBe('auth-username-error')
    expect(w.get('#auth-username-error').text()).toContain('请输入用户名')
    expect(w.get('#auth-password-error').text()).toContain('请输入密码')
    expect(document.activeElement).toBe(username.element)
    expect(useSessionStore().isAuthenticated).toBe(false)
  })

  it('登录与注册入口不展示原型标注、流程步骤或印章 logo', async () => {
    const w = await mountAt('/login', 'login')
    expect(w.text()).not.toContain('Spec 001')
    expect(w.text()).not.toContain('切割')
    expect(w.find('.brand-seal').exists()).toBe(false)
    expect(w.get('.brand-name').text()).toContain('LegalArg')

    await router.push('/register')
    await flushPromises()
    const registerWrapper = mount(AuthView, {
      props: { mode: 'register' },
      global: { plugins: [pinia, router] },
      attachTo: document.body,
    })
    expect(registerWrapper.text()).not.toContain('Spec 001')
    expect(registerWrapper.find('.brand-seal').exists()).toBe(false)
    registerWrapper.unmount()
  })

  it('登录请求进行中时禁用提交并显示登录中，完成后才跳转', async () => {
    let resolveLogin!: (value: AuthSession) => void
    const pending = new Promise<AuthSession>((resolve) => {
      resolveLogin = resolve
    })
    vi.spyOn(authService, 'login').mockReturnValueOnce(pending)

    const w = await mountAt('/login', 'login')
    await w.get('#auth-username').setValue('user01')
    await w.get('#auth-password').setValue(DEMO_PASSWORD)
    await w.get('form').trigger('submit')
    await nextTick()

    const submit = w.get('button[type="submit"]')
    expect(submit.attributes('disabled')).toBeDefined()
    expect(submit.text()).toContain('登录中')
    expect(w.get('#auth-password').attributes('disabled')).toBeDefined()
    expect(router.currentRoute.value.path).toBe('/login')

    resolveLogin({
      accessToken: 'token-from-server',
      user: { id: '01J00000000000000000000001', username: 'user01', accountType: 'normal', permissions: [] },
    })
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/my-tasks')
  })

  it('未登录访问受保护页后登录，会回到原目标页面', async () => {
    await router.push('/guides')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/guides')

    wrapper = mount(AuthView, {
      props: { mode: 'login' },
      global: { plugins: [pinia, router] },
      attachTo: document.body,
    })
    await fillAndSubmit(wrapper, 'user01', DEMO_PASSWORD)
    expect(router.currentRoute.value.path).toBe('/guides')
  })

  it('注册成功后成为普通用户并回到登录页，登录页预填用户名', async () => {
    const w = await mountAt('/register', 'register')
    await fillAndSubmit(w, 'new-user', 'new-password')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.registered).toBe('1')
    expect(router.currentRoute.value.query.username).toBe('new-user')

    w.unmount()
    wrapper = mount(App, {
      global: { plugins: [pinia, router] },
      attachTo: document.body,
    })
    await flushPromises()
    expect((wrapper.get('#auth-username').element as HTMLInputElement).value).toBe('new-user')
    expect(wrapper.text()).toContain('注册成功')

    await wrapper.get('#auth-password').setValue('new-password')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    const session = useSessionStore()
    expect(session.user).toEqual({
      id: expect.stringMatching(/^[0-9A-HJKMNP-TV-Z]{26}$/),
      username: 'new-user',
      displayName: null,
      accountType: 'normal',
      permissions: [],
    })
    expect(session.user?.id).not.toBe('new-user')
    expect(router.currentRoute.value.path).toBe('/my-tasks')
  })

  it('重复用户名注册显示与用户名字段关联的错误', async () => {
    const w = await mountAt('/register', 'register')
    await fillAndSubmit(w, 'user01', DEMO_PASSWORD)

    expect(router.currentRoute.value.name).toBe('register')
    expect(w.get('#auth-username-error').text()).toContain('已被占用')
    expect(w.get('#auth-username').attributes('aria-invalid')).toBe('true')
  })
})

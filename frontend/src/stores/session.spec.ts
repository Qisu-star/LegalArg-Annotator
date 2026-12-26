import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { authService } from '@/api/auth'
import { AuthApiError } from '@/api/errors'
import type { AuthSession } from '@/api/types'
import { useSessionStore } from './session'

vi.mock('@/api/auth', () => ({
  authService: {
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  },
}))

const mockedAuth = vi.mocked(authService)

const normalSession: AuthSession = {
  accessToken: 'token-user01',
  user: { id: '01J00000000000000000000001', username: 'user01', accountType: 'normal', permissions: [] },
}

describe('session store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('登录成功只把凭据保存在内存 store 中', async () => {
    mockedAuth.login.mockResolvedValue(normalSession)
    const store = useSessionStore()

    await store.login('  user01  ', 'LegalArg2026')

    expect(mockedAuth.login).toHaveBeenCalledWith({ username: 'user01', password: 'LegalArg2026' })
    expect(store.isAuthenticated).toBe(true)
    expect(store.user).toEqual(normalSession.user)
    expect(store.accessToken).toBe('token-user01')
    expect(store.defaultPath).toBe('/my-tasks')
    expect(store.navItems.map((item) => item.label)).toEqual(['我的任务', '指南列表'])
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })

  it('登录失败时不留下任何会话状态', async () => {
    mockedAuth.login.mockRejectedValue(new AuthApiError(401, 'INVALID_CREDENTIALS', '用户名或密码错误'))
    const store = useSessionStore()

    await expect(store.login('user01', 'wrong')).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    expect(store.isAuthenticated).toBe(false)
    expect(store.user).toBeNull()
    expect(store.accessToken).toBeNull()
  })

  it('退出会调用服务端并清空本地会话；即使服务端失败也必须清空', async () => {
    mockedAuth.login.mockResolvedValue(normalSession)
    mockedAuth.logout.mockRejectedValueOnce(new Error('network down'))
    const store = useSessionStore()
    await store.login('user01', 'LegalArg2026')

    await expect(store.logout()).resolves.toBeUndefined()
    expect(store.isAuthenticated).toBe(false)
    expect(store.user).toBeNull()
    expect(store.accessToken).toBeNull()
    expect(localStorage.length).toBe(0)
  })
})

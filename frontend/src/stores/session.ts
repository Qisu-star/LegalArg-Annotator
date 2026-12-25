import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { authService } from '@/api/auth'
import type { AuthUser } from '@/api/types'
import { defaultPathFor, getNavItems, roleTagsFor } from '@/router/access'

/**
 * 登录会话只保存在内存：不使用 localStorage / sessionStorage；
 * 刷新页面后凭据丢失，由路由守卫带用户回到登录页（Spec 001 BR-03）。
 */
export const useSessionStore = defineStore('session', () => {
  const accessToken = ref<string | null>(null)
  const user = ref<AuthUser | null>(null)

  const isAuthenticated = computed(() => Boolean(accessToken.value && user.value))
  const navItems = computed(() => getNavItems(user.value))
  const roleTags = computed(() => roleTagsFor(user.value))
  const defaultPath = computed(() => defaultPathFor(user.value))

  async function login(username: string, password: string): Promise<AuthUser> {
    const session = await authService.login({ username: username.trim(), password })
    accessToken.value = session.accessToken
    user.value = session.user
    return session.user
  }

  async function register(username: string, password: string): Promise<AuthUser> {
    return authService.register({ username: username.trim(), password })
  }

  async function logout(): Promise<void> {
    const token = accessToken.value
    try {
      await authService.logout(token)
    } catch {
      // 退出以客户端清除会话为准：即使服务端记录失败，也不能让本地继续保持已登录状态。
    } finally {
      accessToken.value = null
      user.value = null
    }
  }

  function clearSession(): void {
    accessToken.value = null
    user.value = null
  }

  return {
    accessToken,
    user,
    isAuthenticated,
    navItems,
    roleTags,
    defaultPath,
    login,
    register,
    logout,
    clearSession,
  }
})

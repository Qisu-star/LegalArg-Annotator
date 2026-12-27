import { ref } from 'vue'
import { defineStore } from 'pinia'
import * as usersApi from '@/api/users'
import type { AdminUserSummary, PermissionBit } from '@/api/users'
import { useSessionStore } from './session'

/**
 * 用户管理状态（002 接线）。复用 A 的 UserManagementView 模板，数据源替换为真实接口。
 */
export const useUserStore = defineStore('user', () => {
  const session = useSessionStore()

  const users = ref<AdminUserSummary[]>([])
  const state = ref<'loading' | 'ready' | 'error'>('loading')
  const errorMessage = ref('')

  async function loadUsers() {
    state.value = 'loading'
    errorMessage.value = ''
    try {
      users.value = await usersApi.listUsers(session.accessToken)
      state.value = 'ready'
    } catch (error) {
      errorMessage.value = error instanceof Error ? error.message : '无法加载用户，请稍后重试'
      state.value = 'error'
    }
  }

  async function updateTags(id: string, permissions: PermissionBit[]): Promise<AdminUserSummary> {
    const updated = await usersApi.updateUserTags(id, permissions, session.accessToken)
    users.value = users.value.map((user) => (user.id === updated.id ? updated : user))
    return updated
  }

  return { users, state, errorMessage, loadUsers, updateTags }
})

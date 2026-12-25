import type { AuthUser, PermissionBit } from '@/api/types'

export type AccessRule = 'normal' | 'admin' | 'teaching' | 'any'

export interface NavItem {
  label: string
  to: string
}

const PERMISSION_LABELS: Record<PermissionBit, string> = {
  student: '学生',
  teacher: '教师',
  expert: '专家',
}

export function hasTeachingPermission(user: AuthUser | null | undefined): boolean {
  return Boolean(
    user?.accountType === 'normal' &&
      user.permissions.some((permission) => permission === 'student' || permission === 'teacher'),
  )
}

/** 严格按 Spec 001 AC-05 的顺序生成顶部导航；不把“设计基线”等原型入口带进正式界面。 */
export function getNavItems(user: AuthUser | null | undefined): NavItem[] {
  if (!user) return []

  if (user.accountType === 'admin') {
    return [
      { label: '任务管理', to: '/tasks' },
      { label: '指南列表', to: '/guides' },
      { label: '用户管理', to: '/users' },
    ]
  }

  const items: NavItem[] = [
    { label: '我的任务', to: '/my-tasks' },
    { label: '指南列表', to: '/guides' },
  ]
  if (hasTeachingPermission(user)) {
    items.push({ label: '作业列表', to: '/homework' })
  }
  return items
}

export function defaultPathFor(user: AuthUser | null | undefined): string {
  return user?.accountType === 'admin' ? '/tasks' : '/my-tasks'
}

export function canAccess(user: AuthUser | null | undefined, access: AccessRule | undefined): boolean {
  if (!user) return false
  if (!access || access === 'any') return true

  if (user.accountType === 'admin') {
    return access === 'admin'
  }

  if (access === 'admin') return false
  if (access === 'normal') return true
  if (access === 'teaching') return hasTeachingPermission(user)
  return false
}

/** 账号区展示的账号类型/权限位标签。 */
export function roleTagsFor(user: AuthUser | null | undefined): string[] {
  if (!user) return []
  if (user.accountType === 'admin') return ['系统管理员']

  const tags = ['普通用户']
  for (const permission of ['student', 'teacher', 'expert'] as const) {
    if (user.permissions.includes(permission)) {
      tags.push(PERMISSION_LABELS[permission])
    }
  }
  return tags
}

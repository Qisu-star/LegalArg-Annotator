import { AuthApiError } from './errors'
import type { AuthCredentials, AuthService } from './authTypes'
import type { AuthSession, AuthUser, PermissionBit } from './types'

export const DEMO_PASSWORD = 'LegalArg2026'

export const DEMO_ACCOUNTS: ReadonlyArray<{
  id: string
  label: string
  hint: string
}> = [
  { id: 'user01', label: '普通用户', hint: '我的任务、指南列表' },
  { id: 'teacher01', label: '教师', hint: '增加作业列表' },
  { id: 'student01', label: '学生', hint: '增加作业列表' },
  { id: 'expert01', label: '专家', hint: '仅增加专家权限位' },
  { id: 'admin', label: '管理员', hint: '任务管理、指南列表、用户管理' },
]

interface MockAccount extends AuthUser {
  password: string
}

function seedAccounts(): MockAccount[] {
  return [
    { id: 'user01', password: DEMO_PASSWORD, accountType: 'normal', permissions: [] },
    { id: 'teacher01', password: DEMO_PASSWORD, accountType: 'normal', permissions: ['teacher'] },
    { id: 'student01', password: DEMO_PASSWORD, accountType: 'normal', permissions: ['student'] },
    { id: 'expert01', password: DEMO_PASSWORD, accountType: 'normal', permissions: ['expert'] },
    { id: 'teacher02', password: DEMO_PASSWORD, accountType: 'normal', permissions: ['teacher', 'expert'] },
    { id: 'admin', password: DEMO_PASSWORD, accountType: 'admin', permissions: [] },
  ]
}

let accounts = seedAccounts()

/** 仅用于测试和本地演示重置；真实适配器没有这个入口。 */
export function resetMockAuthState() {
  accounts = seedAccounts()
}

function toPublicUser(account: MockAccount): AuthUser {
  return {
    id: account.id,
    accountType: account.accountType,
    permissions: [...account.permissions] as PermissionBit[],
  }
}

function validateCredentials(credentials: AuthCredentials): AuthCredentials {
  const username = credentials.username.trim()
  const fieldErrors: Record<string, string> = {}
  if (!username) fieldErrors.username = '请输入用户名'
  if (!credentials.password) fieldErrors.password = '请输入密码'
  if (Object.keys(fieldErrors).length > 0) {
    throw new AuthApiError(422, 'VALIDATION_FAILED', '请检查表单中的必填项', fieldErrors)
  }
  return { username, password: credentials.password }
}

export const mockAuthService: AuthService = {
  async register(credentials: AuthCredentials): Promise<AuthUser> {
    const { username, password } = validateCredentials(credentials)
    if (accounts.some((account) => account.id === username)) {
      throw new AuthApiError(409, 'ACCOUNT_TAKEN', '该用户名已被占用', { username: '该用户名已被占用，请更换后重试' })
    }
    const account: MockAccount = {
      id: username,
      password,
      accountType: 'normal',
      permissions: [],
    }
    accounts = [...accounts, account]
    return toPublicUser(account)
  },

  async login(credentials: AuthCredentials): Promise<AuthSession> {
    const { username, password } = validateCredentials(credentials)
    const account = accounts.find(
      (candidate) => candidate.id === username && candidate.password === password,
    )
    if (!account) {
      throw new AuthApiError(401, 'INVALID_CREDENTIALS', '用户名或密码错误')
    }
    return {
      accessToken: `mock-access-${account.id}-${Date.now()}`,
      user: toPublicUser(account),
    }
  },

  async logout(): Promise<void> {
    // 原型仅模拟退出动作；真实会话清理由服务端适配器处理。
  },
}

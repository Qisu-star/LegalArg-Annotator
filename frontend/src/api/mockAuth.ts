import { AuthApiError } from './errors'
import type { AuthCredentials, AuthService } from './authTypes'
import type { AuthSession, AuthUser, PermissionBit } from './types'

export const DEMO_PASSWORD = 'LegalArg2026'

export const DEMO_ACCOUNTS: ReadonlyArray<{
  username: string
  label: string
  hint: string
}> = [
  { username: 'user01', label: '普通用户', hint: '我的任务、指南列表' },
  { username: 'teacher01', label: '教师', hint: '增加作业列表' },
  { username: 'student01', label: '学生', hint: '增加作业列表' },
  { username: 'expert01', label: '专家', hint: '仅增加专家权限位' },
  { username: 'admin', label: '管理员', hint: '任务管理、指南列表、用户管理' },
]

interface MockAccount extends AuthUser {
  password: string
}

/** 生成 mock 用 ULID 形态的 26 位大写 ID；真实后端负责签发正式 ULID。 */
function newMockUserId(): string {
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
  let time = Date.now()
  let timePart = ''
  for (let index = 0; index < 10; index += 1) {
    timePart = alphabet[time % alphabet.length] + timePart
    time = Math.floor(time / alphabet.length)
  }
  let randomPart = ''
  for (let index = 0; index < 16; index += 1) {
    randomPart += alphabet[Math.floor(Math.random() * alphabet.length)]
  }
  return timePart + randomPart
}

function createAccount(
  username: string,
  password: string,
  accountType: AuthUser['accountType'],
  permissions: PermissionBit[],
): MockAccount {
  return {
    id: newMockUserId(),
    username,
    displayName: null,
    password,
    accountType,
    permissions,
  }
}

function seedAccounts(): MockAccount[] {
  return [
    createAccount('user01', DEMO_PASSWORD, 'normal', []),
    createAccount('teacher01', DEMO_PASSWORD, 'normal', ['teacher']),
    createAccount('student01', DEMO_PASSWORD, 'normal', ['student']),
    createAccount('expert01', DEMO_PASSWORD, 'normal', ['expert']),
    createAccount('teacher02', DEMO_PASSWORD, 'normal', ['teacher', 'expert']),
    createAccount('admin', DEMO_PASSWORD, 'admin', []),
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
    username: account.username,
    displayName: account.displayName ?? null,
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
    if (accounts.some((account) => account.username === username)) {
      throw new AuthApiError(409, 'ACCOUNT_TAKEN', '该用户名已被占用', { username: '该用户名已被占用，请更换后重试' })
    }
    const account = createAccount(username, password, 'normal', [])
    accounts = [...accounts, account]
    return toPublicUser(account)
  },

  async login(credentials: AuthCredentials): Promise<AuthSession> {
    const { username, password } = validateCredentials(credentials)
    const account = accounts.find(
      (candidate) => candidate.username === username && candidate.password === password,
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

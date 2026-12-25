import { api } from './client'
import { AuthApiError } from './errors'
import type { AuthCredentials, AuthService } from './authTypes'
import type { AuthSession, AuthUser } from './types'

function toAuthApiError(status: number, body: unknown): AuthApiError {
  if (body && typeof body === 'object') {
    const candidate = body as {
      code?: unknown
      message?: unknown
      details?: unknown
    }
    const code = typeof candidate.code === 'string' ? candidate.code : 'UNKNOWN_ERROR'
    const message = typeof candidate.message === 'string' ? candidate.message : '请求失败，请稍后重试'
    const fieldErrors: Record<string, string> = {}
    const details = candidate.details as { fields?: unknown } | undefined
    if (Array.isArray(details?.fields)) {
      for (const item of details.fields) {
        if (item && typeof item === 'object') {
          const field = item as { field?: unknown; message?: unknown }
          if (typeof field.field === 'string' && typeof field.message === 'string') {
            fieldErrors[field.field] = field.message
          }
        }
      }
    }
    return new AuthApiError(status, code, message, fieldErrors)
  }
  return new AuthApiError(status, 'UNKNOWN_ERROR', '请求失败，请稍后重试')
}

function toNetworkError(): AuthApiError {
  return new AuthApiError(0, 'NETWORK_ERROR', '无法连接到后端服务，请稍后重试')
}

export const httpAuthService: AuthService = {
  async register(credentials: AuthCredentials): Promise<AuthUser> {
    try {
      const { data, error, response } = await api.POST('/auth/register', {
        body: { username: credentials.username.trim(), password: credentials.password },
      })
      if (error || !data) throw toAuthApiError(response.status, error)
      return data
    } catch (error) {
      if (error instanceof AuthApiError) throw error
      throw toNetworkError()
    }
  },

  async login(credentials: AuthCredentials): Promise<AuthSession> {
    try {
      const { data, error, response } = await api.POST('/auth/login', {
        body: { username: credentials.username.trim(), password: credentials.password },
      })
      if (error || !data) throw toAuthApiError(response.status, error)
      return data
    } catch (error) {
      if (error instanceof AuthApiError) throw error
      throw toNetworkError()
    }
  },

  async logout(accessToken?: string | null): Promise<void> {
    const { error, response } = await api.POST('/auth/logout', {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    })
    if (error) {
      // 退出时客户端无论如何都会清理内存会话；这里只把服务端失败交给调用方记录/忽略。
      throw toAuthApiError(response.status, error)
    }
  },
}

import { api } from './client'
import { ApiRequestError, codeOf, errorMessageOf } from './errors'
import type { components } from './schema'

export type AdminUserSummary = components['schemas']['AdminUserSummary']
export type AssignableUser = components['schemas']['AssignableUser']
export type PermissionBit = components['schemas']['PermissionBit']

function authHeaders(token: string | null): Record<string, string> | undefined {
  return token ? { Authorization: `Bearer ${token}` } : undefined
}

export async function listAssignableUsers(token: string | null, q?: string): Promise<AssignableUser[]> {
  const { data, error, response } = await api.GET('/users/assignable', {
    params: { query: { page: 1, pageSize: 100, ...(q ? { q } : {}) } },
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data.items
}

export async function listUsers(token: string | null): Promise<AdminUserSummary[]> {
  const { data, error, response } = await api.GET('/users', { headers: authHeaders(token) })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

export async function updateUserTags(
  id: string,
  permissions: PermissionBit[],
  token: string | null,
): Promise<AdminUserSummary> {
  const { data, error, response } = await api.PATCH('/users/{id}/tags', {
    params: { path: { id } },
    body: { permissions },
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

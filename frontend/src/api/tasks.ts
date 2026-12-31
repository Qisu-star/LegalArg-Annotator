import { api, apiBaseUrl } from './client'
import { ApiRequestError, codeOf, errorMessageOf } from './errors'
import type { components } from './schema'

export type DocumentImportResponse = components['schemas']['DocumentImportResponse']
export type ReasoningExtractionResponse = components['schemas']['ReasoningExtractionResponse']
export type CreateTaskPayload = components['schemas']['CreateTaskRequest']
export type CreateTaskResponse = components['schemas']['CreateTaskResponse']
export type MyTaskPage = components['schemas']['MyTaskPage']
export type MyTaskItem = components['schemas']['MyTaskItem']
export type ManagedTaskPage = components['schemas']['ManagedTaskPage']
export type ManagedTaskItem = components['schemas']['ManagedTaskItem']
export type ExportBrief = components['schemas']['ExportBrief']

function authHeaders(token: string | null): Record<string, string> | undefined {
  return token ? { Authorization: `Bearer ${token}` } : undefined
}

async function responseBody(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/**
 * 文书导入使用 multipart/form-data；响应类型来自生成的 OpenAPI schema。
 * 这里不经过 openapi-fetch 的对象 body 序列化，避免 FormData 被当作 JSON。
 */
export async function importDocument(file: File, token: string | null): Promise<DocumentImportResponse> {
  const formData = new FormData()
  formData.append('file', file)
  let response: Response
  try {
    response = await fetch(`${apiBaseUrl}/documents/import`, {
      method: 'POST',
      headers: authHeaders(token),
      body: formData,
    })
  } catch {
    throw new ApiRequestError(0, 'NETWORK_ERROR', '无法连接到后端服务，请稍后重试')
  }
  const body = await responseBody(response)
  if (!response.ok || !body) {
    throw new ApiRequestError(response.status, codeOf(body), errorMessageOf(body))
  }
  return body as DocumentImportResponse
}

export async function extractReasoning(
  fullText: string,
  token: string | null,
): Promise<ReasoningExtractionResponse> {
  const { data, error, response } = await api.POST('/documents/extract-reasoning', {
    body: { fullText },
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

export async function createTask(
  payload: CreateTaskPayload,
  token: string | null,
): Promise<CreateTaskResponse> {
  const { data, error, response } = await api.POST('/tasks', {
    body: payload,
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

export interface TaskListQuery {
  q?: string
  page?: number
  pageSize?: number
}

export async function listMyTasks(token: string | null, query: TaskListQuery = {}): Promise<MyTaskPage> {
  const { data, error, response } = await api.GET('/tasks/mine', {
    params: { query: { ...(query.q ? { q: query.q } : {}), page: query.page, pageSize: query.pageSize } },
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

export async function listManagedTasks(
  token: string | null,
  query: TaskListQuery = {},
): Promise<ManagedTaskPage> {
  const { data, error, response } = await api.GET('/tasks', {
    params: { query: { ...(query.q ? { q: query.q } : {}), page: query.page, pageSize: query.pageSize } },
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

import { api, apiBaseUrl } from './client'
import { ApiRequestError, codeOf, errorMessageOf } from './errors'
import type { components } from './schema'

export type TaskResult = components['schemas']['TaskResult']
export type DocumentResult = components['schemas']['DocumentResult']
export type ExportRecord = components['schemas']['ExportRecord']
export type ExportFormat = components['schemas']['ExportFormat']
export type DiagramExportFormat = components['schemas']['DiagramExportFormat']
export type CreateExportRequest = components['schemas']['CreateExportRequest']
export type DiagramAssetUpload = components['schemas']['DiagramAssetUpload']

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

export async function getTaskResult(taskId: string, token: string | null): Promise<TaskResult> {
  const { data, error, response } = await api.GET('/tasks/{taskId}/result', {
    params: { path: { taskId } },
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

export async function listTaskExports(
  taskId: string,
  token: string | null,
): Promise<ExportRecord[]> {
  const { data, error, response } = await api.GET('/tasks/{taskId}/exports', {
    params: { path: { taskId } },
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

export async function createExport(
  taskId: string,
  payload: CreateExportRequest,
  token: string | null,
): Promise<ExportRecord> {
  const { data, error, response } = await api.POST('/tasks/{taskId}/exports', {
    params: { path: { taskId } },
    body: payload,
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

export async function getExport(exportId: string, token: string | null): Promise<ExportRecord> {
  const { data, error, response } = await api.GET('/exports/{exportId}', {
    params: { path: { exportId } },
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

export async function uploadDiagramAssets(
  taskId: string,
  format: DiagramExportFormat,
  files: File[],
  token: string | null,
): Promise<DiagramAssetUpload> {
  const formData = new FormData()
  formData.append('format', format)
  for (const file of files) {
    formData.append('files', file)
  }
  let response: Response
  try {
    response = await fetch(`${apiBaseUrl}/tasks/${taskId}/exports/diagram-assets`, {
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
  return body as DiagramAssetUpload
}

export async function downloadExport(exportId: string, token: string | null): Promise<Blob> {
  let response: Response
  try {
    response = await fetch(`${apiBaseUrl}/exports/${exportId}/download`, {
      method: 'GET',
      headers: authHeaders(token),
    })
  } catch {
    throw new ApiRequestError(0, 'NETWORK_ERROR', '无法连接到后端服务，请稍后重试')
  }
  if (!response.ok) {
    const body = await responseBody(response)
    throw new ApiRequestError(response.status, codeOf(body), errorMessageOf(body))
  }
  return response.blob()
}

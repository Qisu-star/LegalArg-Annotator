import { api } from './client'
import { ApiRequestError, codeOf, errorMessageOf } from './errors'
import type { components } from './schema'

export type AnnotationMineResponse = components['schemas']['AnnotationMineResponse']
export type AnnotationDraftView = components['schemas']['AnnotationDraftView']
export type AnnotationCuttingVersion = components['schemas']['AnnotationCuttingVersion']
export type AnnotationSubmitResponse = components['schemas']['AnnotationSubmitResponse']
export type CuttingUnit = components['schemas']['CuttingUnit']

function authHeaders(token: string | null): Record<string, string> | undefined {
  return token ? { Authorization: `Bearer ${token}` } : undefined
}

function toRequestError(status: number, body: unknown): ApiRequestError {
  return new ApiRequestError(status, codeOf(body), errorMessageOf(body))
}

export async function getCuttingMine(
  taskId: string,
  docId: string,
  token: string | null,
): Promise<AnnotationMineResponse> {
  const { data, error, response } = await api.GET('/annotations/{taskId}/{docId}/{stage}/mine', {
    params: { path: { taskId, docId, stage: 'cutting' } },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data
}

export async function saveCuttingDraft(
  taskId: string,
  docId: string,
  token: string | null,
  units: CuttingUnit[],
): Promise<AnnotationDraftView> {
  const { data, error, response } = await api.PUT('/annotations/{taskId}/{docId}/{stage}/draft', {
    params: { path: { taskId, docId, stage: 'cutting' } },
    body: { units },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data
}

export async function submitCutting(
  taskId: string,
  docId: string,
  token: string | null,
  requestId: string,
  units: CuttingUnit[],
): Promise<AnnotationSubmitResponse> {
  const { data, error, response } = await api.POST('/annotations/{taskId}/{docId}/{stage}/submit', {
    params: { path: { taskId, docId, stage: 'cutting' } },
    body: { requestId, units },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data
}

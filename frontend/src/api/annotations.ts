import { api } from './client'
import { ApiRequestError, codeOf, errorMessageOf } from './errors'
import type { components } from './schema'

export type AnnotationMineResponse = components['schemas']['AnnotationMineResponse']
export type AnnotationDraftView = components['schemas']['AnnotationDraftView']
export type AnnotationCuttingVersion = components['schemas']['AnnotationCuttingVersion']
export type AnnotationSubmitResponse = components['schemas']['AnnotationSubmitResponse']
export type CuttingUnit = components['schemas']['CuttingUnit']
export type ElementMineResponse = components['schemas']['ElementAnnotationMineResponse']
export type ElementDraftView = components['schemas']['ElementDraftView']
export type ElementAssignmentInput = components['schemas']['ElementAssignmentInput']
export type ElementAssignment = components['schemas']['ElementAssignment']
export type RelationMineResponse = components['schemas']['RelationAnnotationMineResponse']
export type RelationDraftView = components['schemas']['RelationDraftView']
export type AnnotationRelation = components['schemas']['AnnotationRelation']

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
  // 契约的 GET 响应是 cutting/element/relation 的 oneOf；本函数固定请求 cutting。
  return data as AnnotationMineResponse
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
  // 契约的 PUT 响应是三种阶段的 oneOf；本函数固定保存 cutting 草稿。
  return data as AnnotationDraftView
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

export async function getElementMine(
  taskId: string,
  docId: string,
  token: string | null,
): Promise<ElementMineResponse> {
  const { data, error, response } = await api.GET('/annotations/{taskId}/{docId}/{stage}/mine', {
    params: { path: { taskId, docId, stage: 'element' } },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  // 契约的 GET 响应按 stage 为 oneOf；本函数固定请求 element。
  return data as ElementMineResponse
}

export async function saveElementDraft(
  taskId: string,
  docId: string,
  token: string | null,
  elements: ElementAssignmentInput[],
): Promise<ElementDraftView> {
  const { data, error, response } = await api.PUT('/annotations/{taskId}/{docId}/{stage}/draft', {
    params: { path: { taskId, docId, stage: 'element' } },
    body: { elements },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data as ElementDraftView
}

export async function submitElement(
  taskId: string,
  docId: string,
  token: string | null,
  requestId: string,
  elements: ElementAssignment[],
): Promise<AnnotationSubmitResponse> {
  const { data, error, response } = await api.POST('/annotations/{taskId}/{docId}/{stage}/submit', {
    params: { path: { taskId, docId, stage: 'element' } },
    body: { requestId, elements },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data
}

export async function getRelationMine(
  taskId: string,
  docId: string,
  token: string | null,
): Promise<RelationMineResponse> {
  const { data, error, response } = await api.GET('/annotations/{taskId}/{docId}/{stage}/mine', {
    params: { path: { taskId, docId, stage: 'relation' } },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  // 契约的 GET 响应按 stage 为 oneOf；本函数固定请求 relation。
  return data as RelationMineResponse
}

export async function saveRelationDraft(
  taskId: string,
  docId: string,
  token: string | null,
  relations: AnnotationRelation[],
  layout: Record<string, unknown> | null,
): Promise<RelationDraftView> {
  const { data, error, response } = await api.PUT('/annotations/{taskId}/{docId}/{stage}/draft', {
    params: { path: { taskId, docId, stage: 'relation' } },
    body: { relations, layout: layout ?? undefined },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data as RelationDraftView
}

export async function submitRelation(
  taskId: string,
  docId: string,
  token: string | null,
  requestId: string,
  relations: AnnotationRelation[],
  layout: Record<string, unknown> | null,
): Promise<AnnotationSubmitResponse> {
  const { data, error, response } = await api.POST('/annotations/{taskId}/{docId}/{stage}/submit', {
    params: { path: { taskId, docId, stage: 'relation' } },
    body: { requestId, relations, layout: layout ?? undefined },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data
}

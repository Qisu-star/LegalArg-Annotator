import { api } from './client'
import { ApiRequestError, codeOf, errorMessageOf } from './errors'
import type { components } from './schema'

export type AdjudicationStage = components['schemas']['AnnotationStage']
export type AdjudicationPending = components['schemas']['AdjudicationPending']
export type AdjudicationDetail = components['schemas']['AdjudicationDetail']
export type AdjudicationStartRequest = components['schemas']['AdjudicationStartRequest']
export type AdjudicationDraftRequest = components['schemas']['AdjudicationDraftRequest']
export type AdjudicationResultRequest = components['schemas']['AdjudicationResultRequest']
export type AdjudicationSubmission = components['schemas']['AdjudicationSubmission']
export type AdjudicationElementDiff = components['schemas']['ElementDiff']
export type AdjudicationRelationDiff = components['schemas']['RelationDiff']
export type AdjudicationCuttingBoundaryDiff = components['schemas']['CuttingBoundaryDiff']
export type AdjudicationConfirmResponse = components['schemas']['AdjudicationConfirmResponse']
export type AdjudicationActionResponse = components['schemas']['AdjudicationActionResponse']
export type AdjudicationComment = components['schemas']['AdjudicationComment']
export type AdjudicationCommentRequest = components['schemas']['AdjudicationCommentRequest']
export type AdjudicationCommentsResponse = components['schemas']['AdjudicationCommentsResponse']
export type AdjudicationSourceMapping = components['schemas']['SourceMapping']
export type AdjudicationConsistency = components['schemas']['ConsistencySummary']
export type AdjudicationExpert = components['schemas']['AdjudicationExpert']

function authHeaders(token: string | null): Record<string, string> | undefined {
  return token ? { Authorization: `Bearer ${token}` } : undefined
}

function toRequestError(status: number, body: unknown): ApiRequestError {
  return new ApiRequestError(status, codeOf(body), errorMessageOf(body))
}

export async function getPendingAdjudication(
  taskId: string,
  docId: string,
  stage: AdjudicationStage,
  token: string | null,
): Promise<AdjudicationPending> {
  const { data, error, response } = await api.GET('/adjudications/pending', {
    params: { query: { taskId, docId, stage } },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data
}

export async function startAdjudication(
  payload: AdjudicationStartRequest,
  token: string | null,
): Promise<AdjudicationDetail> {
  const { data, error, response } = await api.POST('/adjudications/start', {
    body: payload,
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data
}

export async function getAdjudication(
  adjudicationId: string,
  token: string | null,
): Promise<AdjudicationDetail> {
  const { data, error, response } = await api.GET('/adjudications/{adjudicationId}', {
    params: { path: { adjudicationId } },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data
}

export async function saveAdjudicationDraft(
  adjudicationId: string,
  payload: AdjudicationDraftRequest,
  token: string | null,
): Promise<AdjudicationDetail> {
  const { data, error, response } = await api.PUT('/adjudications/{adjudicationId}/draft', {
    params: { path: { adjudicationId } },
    body: payload,
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data
}

export async function confirmAdjudication(
  adjudicationId: string,
  requestId: string,
  token: string | null,
): Promise<AdjudicationConfirmResponse> {
  const { data, error, response } = await api.POST('/adjudications/{adjudicationId}/confirm', {
    params: { path: { adjudicationId } },
    body: { requestId },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data
}

export async function rejectAdjudication(
  adjudicationId: string,
  comments: AdjudicationCommentRequest[],
  token: string | null,
): Promise<AdjudicationActionResponse> {
  const { data, error, response } = await api.POST('/adjudications/{adjudicationId}/reject', {
    params: { path: { adjudicationId } },
    body: { comments },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data
}

export async function cancelAdjudication(
  adjudicationId: string,
  token: string | null,
): Promise<AdjudicationActionResponse> {
  const { data, error, response } = await api.POST('/adjudications/{adjudicationId}/cancel', {
    params: { path: { adjudicationId } },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data
}

export async function transferAdjudication(
  adjudicationId: string,
  expertId: string,
  token: string | null,
): Promise<AdjudicationActionResponse> {
  const { data, error, response } = await api.POST('/adjudications/{adjudicationId}/transfer', {
    params: { path: { adjudicationId } },
    body: { expertId },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data
}

export async function listAdjudicationComments(
  adjudicationId: string,
  token: string | null,
): Promise<AdjudicationCommentsResponse> {
  const { data, error, response } = await api.GET('/adjudications/{adjudicationId}/comments', {
    params: { path: { adjudicationId } },
    headers: authHeaders(token),
  })
  if (error || !data) throw toRequestError(response.status, error)
  return data
}

import { api } from './client'
import { ApiRequestError, codeOf, errorMessageOf } from './errors'
import type { components } from './schema'

export type GuideSummary = components['schemas']['GuideSummary']
export type GuideDetail = components['schemas']['GuideDetail']

export interface PublishGuidePayload {
  name: string
  version: string
  content: string
  tags: string[]
  sourceFileName?: string
}

function authHeaders(token: string | null): Record<string, string> | undefined {
  return token ? { Authorization: `Bearer ${token}` } : undefined
}

export async function listGuides(token: string | null): Promise<GuideSummary[]> {
  const { data, error, response } = await api.GET('/guides', { headers: authHeaders(token) })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

export async function getGuide(id: string, token: string | null): Promise<GuideDetail> {
  const { data, error, response } = await api.GET('/guides/{id}', {
    params: { path: { id } },
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

export async function extractGuideTags(content: string, token: string | null): Promise<string[]> {
  const { data, error, response } = await api.POST('/guides/extract', {
    body: { content },
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data.tags
}

export async function publishGuide(
  payload: PublishGuidePayload,
  token: string | null,
): Promise<GuideDetail> {
  const { data, error, response } = await api.POST('/guides', {
    body: payload,
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

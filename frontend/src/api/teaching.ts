import { api } from './client'
import { ApiRequestError, codeOf, errorMessageOf } from './errors'
import { listGuides } from './guides'
import type { components } from './schema'
import type { TeachingRole } from '@/domain/teaching'

export type HomeworkSummary = components['schemas']['HomeworkSummary']
export type HomeworkDetail = components['schemas']['HomeworkDetail']
export type HomeworkResult = components['schemas']['HomeworkResult']
export type HomeworkStats = components['schemas']['HomeworkStats']
export type HomeworkGuide = components['schemas']['HomeworkGuide']
export type HomeworkPublishPayload = components['schemas']['HomeworkPublishRequest']
export type HomeworkSubmissionPayload = components['schemas']['HomeworkSubmissionRequest']

function authHeaders(token: string | null): Record<string, string> | undefined {
  return token ? { Authorization: `Bearer ${token}` } : undefined
}

/**
 * 014/015 共用的作业列表接口；服务端按有效教学角色（教师优先）裁剪返回字段。
 * role 参数保留用于调用方显式说明当前视角，不改变请求。
 */
export async function loadHomeworkList(
  role: TeachingRole,
  token: string | null,
): Promise<HomeworkSummary[]> {
  void role
  const { data, error, response } = await api.GET('/homework', {
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

export async function publishHomework(
  payload: HomeworkPublishPayload,
  token: string | null,
): Promise<HomeworkDetail> {
  const { data, error, response } = await api.POST('/homework', {
    body: payload,
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

export async function loadHomeworkDetail(
  id: string,
  role: TeachingRole,
  token: string | null,
): Promise<HomeworkDetail> {
  void role
  const { data, error, response } = await api.GET('/homework/{id}', {
    params: { path: { id } },
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

export async function submitHomework(
  id: string,
  payload: HomeworkSubmissionPayload,
  token: string | null,
): Promise<HomeworkResult> {
  const { data, error, response } = await api.POST('/homework/{id}/submissions', {
    params: { path: { id } },
    body: payload,
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

export async function loadHomeworkResult(
  id: string,
  token: string | null,
): Promise<HomeworkResult> {
  const { data, error, response } = await api.GET('/homework/{id}/result', {
    params: { path: { id } },
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

export async function loadHomeworkStats(
  id: string,
  token: string | null,
): Promise<HomeworkStats> {
  const { data, error, response } = await api.GET('/homework/{id}/stats', {
    params: { path: { id } },
    headers: authHeaders(token),
  })
  if (error || !data) {
    throw new ApiRequestError(response.status, codeOf(error), errorMessageOf(error))
  }
  return data
}

/** 发布页复用 003 指南列表；仅暴露作业需要的 id/name/version 摘要。 */
export async function loadTeachingGuides(token: string | null): Promise<HomeworkGuide[]> {
  const guides = await listGuides(token)
  return guides.map((guide) => ({
    id: guide.id,
    name: guide.name,
    version: guide.version,
  }))
}

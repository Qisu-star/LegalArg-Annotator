import createClient from 'openapi-fetch'
import type { paths } from './schema'

export const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080/api'

export const api = createClient<paths>({ baseUrl: apiBaseUrl })

export async function getHealth() {
  try {
    const { data, error } = await api.GET('/health')
    if (error || !data) {
      throw new Error('后端返回异常状态')
    }
    return data
  } catch (error) {
    if (error instanceof Error && error.message === '后端返回异常状态') {
      throw error
    }
    throw new Error('无法连接到后端服务，请确认后端已启动')
  }
}

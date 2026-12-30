import { ref } from 'vue'
import { defineStore } from 'pinia'
import * as guidesApi from '@/api/guides'
import type { GuideDetail, GuideSummary, PublishGuidePayload } from '@/api/guides'
import { useSessionStore } from './session'

/**
 * 指南管理状态（003 接线）。列表为摘要，详情按需拉取全文与标签体系。
 */
export const useGuideStore = defineStore('guide', () => {
  const session = useSessionStore()

  const guides = ref<GuideSummary[]>([])
  const state = ref<'loading' | 'ready' | 'error'>('loading')
  const errorMessage = ref('')
  const details = ref<Record<string, GuideDetail>>({})
  const detailLoading = ref(false)

  async function loadGuides() {
    state.value = 'loading'
    errorMessage.value = ''
    try {
      guides.value = await guidesApi.listGuides(session.accessToken)
      state.value = 'ready'
    } catch (error) {
      errorMessage.value = error instanceof Error ? error.message : '无法加载指南，请稍后重试'
      state.value = 'error'
    }
  }

  async function loadDetail(id: string) {
    if (details.value[id]) return
    detailLoading.value = true
    try {
      details.value[id] = await guidesApi.getGuide(id, session.accessToken)
    } catch (error) {
      errorMessage.value = error instanceof Error ? error.message : '无法加载指南详情，请稍后重试'
    } finally {
      detailLoading.value = false
    }
  }

  function detailFor(id: string | null): GuideDetail | null {
    return id ? details.value[id] ?? null : null
  }

  async function extractTags(content: string): Promise<string[]> {
    return guidesApi.extractGuideTags(content, session.accessToken)
  }

  async function publish(draft: PublishGuidePayload): Promise<GuideDetail> {
    const created = await guidesApi.publishGuide(draft, session.accessToken)
    guides.value = [created, ...guides.value]
    details.value[created.id] = created
    return created
  }

  return {
    guides,
    state,
    errorMessage,
    detailLoading,
    loadGuides,
    loadDetail,
    detailFor,
    extractTags,
    publish,
  }
})

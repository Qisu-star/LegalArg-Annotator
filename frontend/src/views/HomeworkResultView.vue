<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import HomeworkResultCompare from '@/components/HomeworkResultCompare.vue'
import PageState from '@/components/PageState.vue'
import { loadHomeworkDetail, loadHomeworkResult } from '@/api/teaching'
import {
  teachingRoleOf,
  type HomeworkDetail,
  type HomeworkResult,
  type HomeworkType,
} from '@/domain/teaching'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{ homeworkId: string }>()
const session = useSessionStore()
const role = computed(() => teachingRoleOf(session.user?.permissions ?? []))
const result = ref<HomeworkResult | null>(null)
const detail = ref<HomeworkDetail | null>(null)
const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')

function typeLabel(type: HomeworkType): string {
  return type === 'element' ? '命题标注作业' : '关系标注作业'
}

async function load() {
  if (role.value !== 'student') return
  state.value = 'loading'
  errorMessage.value = ''
  try {
    const [resultData, detailData] = await Promise.all([
      loadHomeworkResult(props.homeworkId, session.accessToken),
      loadHomeworkDetail(props.homeworkId, 'student', session.accessToken),
    ])
    result.value = resultData
    detail.value = detailData
    state.value = 'ready'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '无法加载结果，请稍后重试'
    state.value = 'error'
  }
}

onMounted(load)
watch(() => props.homeworkId, load)
</script>

<template>
  <section class="stage-page teaching-page" aria-labelledby="homework-result-title">
    <RouterLink class="stage-back" to="/homework">← 返回作业列表</RouterLink>

    <template v-if="role !== 'student'">
      <PageState
        kind="error"
        title="当前身份不能查看学生结果"
        description="作业结果仅对提交该作业的学生本人可见。"
      />
    </template>

    <PageState v-else-if="state === 'loading'" kind="loading" title="正在加载结果与参考答案…" />
    <PageState
      v-else-if="state === 'error'"
      kind="error"
      title="结果加载失败"
      :description="errorMessage"
      @retry="load"
    />

    <template v-else-if="result && detail">
      <header class="stage-page-head teaching-page-head">
        <div>
          <p class="stage-eyebrow">{{ typeLabel(result.type) }} · RESULT</p>
          <h1 id="homework-result-title">{{ detail.title }} · 我的作答与参考答案</h1>
          <p>提交时间：{{ result.submittedAt }} · 结果仅本人可见 · 作答不可修改</p>
        </div>
      </header>

      <HomeworkResultCompare :result="result" :full-text="detail.document.fullText" />

      <footer class="teaching-form-actions">
        <RouterLink class="stage-button is-primary" to="/homework">返回作业列表</RouterLink>
      </footer>
    </template>
  </section>
</template>

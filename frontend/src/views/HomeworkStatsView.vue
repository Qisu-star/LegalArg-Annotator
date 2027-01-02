<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import PageState from '@/components/PageState.vue'
import { loadHomeworkStats } from '@/api/teaching'
import {
  formatPercent,
  teachingRoleOf,
  type HomeworkStats,
  type HomeworkType,
} from '@/domain/teaching'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{ homeworkId: string }>()
const session = useSessionStore()
const role = computed(() => teachingRoleOf(session.user?.permissions ?? []))
const stats = ref<HomeworkStats | null>(null)
const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')

function typeLabel(type: HomeworkType): string {
  return type === 'element' ? '命题标注作业' : '关系标注作业'
}

async function load() {
  if (role.value !== 'teacher') return
  state.value = 'loading'
  errorMessage.value = ''
  try {
    stats.value = await loadHomeworkStats(props.homeworkId, session.accessToken)
    state.value = 'ready'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '无法加载作业统计'
    state.value = 'error'
  }
}

onMounted(load)
watch(() => props.homeworkId, load)
</script>

<template>
  <section class="stage-page teaching-page" aria-labelledby="homework-stats-title">
    <RouterLink class="stage-back" to="/homework">← 返回作业列表</RouterLink>

    <template v-if="role !== 'teacher'">
      <PageState
        kind="error"
        title="当前身份不能查看作业统计"
        description="统计仅对发布该作业的教师本人可见。"
      />
    </template>

    <PageState v-else-if="state === 'loading'" kind="loading" title="正在加载作业统计…" />
    <PageState
      v-else-if="state === 'error'"
      kind="error"
      title="统计加载失败"
      :description="errorMessage"
      @retry="load"
    />

    <template v-else-if="stats">
      <header class="stage-page-head teaching-page-head">
        <div>
          <p class="stage-eyebrow">{{ typeLabel(stats.type) }} · OVERVIEW</p>
          <h1 id="homework-stats-title">{{ stats.title }} · 作业统计</h1>
          <p>仅展示提交人数与整体正确率，不展示学生身份、原始作答或分歧明细。</p>
        </div>
        <RouterLink
          class="stage-button is-secondary is-small"
          :to="{ name: 'homework-detail', params: { homeworkId: stats.homeworkId } }"
        >
          查看参考答案
        </RouterLink>
      </header>

      <div class="teaching-stats-grid">
        <section class="teaching-stat-card" aria-labelledby="stats-count-label">
          <p id="stats-count-label" class="teaching-stat-label">提交人数</p>
          <p class="teaching-stat-value" data-testid="stats-submitted-count">
            {{ stats.submittedCount }} <small>人</small>
          </p>
          <p class="stage-hint">每名学生仅计一次成功提交</p>
        </section>
        <section class="teaching-stat-card" aria-labelledby="stats-score-label">
          <p id="stats-score-label" class="teaching-stat-label">平均正确率</p>
          <p class="teaching-stat-value" data-testid="stats-average-score">
            <template v-if="stats.submittedCount > 0">{{ formatPercent(stats.averageScore) }}</template>
            <template v-else>暂无提交</template>
          </p>
          <p class="stage-hint">
            {{
              stats.submittedCount > 0
                ? '所有成功提交学生个人正确率的算术平均值'
                : '尚无可计算的提交，正确率暂不可用'
            }}
          </p>
        </section>
      </div>

      <section
        v-if="stats.submittedCount === 0"
        class="teaching-stats-empty"
        role="status"
        aria-labelledby="stats-empty-title"
      >
        <p class="stage-eyebrow">NO SUBMISSIONS</p>
        <h2 id="stats-empty-title">暂无提交</h2>
        <p>当前还没有学生成功提交这份作业。发布后学生完成提交，这里会出现人数与平均正确率。</p>
      </section>

      <section v-else class="teaching-stats-note" aria-labelledby="stats-note-title">
        <p class="stage-eyebrow">AGGREGATE ONLY</p>
        <h2 id="stats-note-title">仅查看整体情况</h2>
        <p>
          统计只基于教学域中学生的首次成功提交计算，不读取正式标注/裁定数据；不提供学生明细、
          复杂统计或图表。
        </p>
      </section>
    </template>
  </section>
</template>

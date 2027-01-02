<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ElementAnswerEditor from '@/components/ElementAnswerEditor.vue'
import PageState from '@/components/PageState.vue'
import RelationAnswerEditor from '@/components/RelationAnswerEditor.vue'
import { loadHomeworkDetail } from '@/api/teaching'
import {
  buildPrecutSegments,
  teachingRoleOf,
  type HomeworkDetail,
  type HomeworkType,
} from '@/domain/teaching'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{ homeworkId: string }>()
const session = useSessionStore()
const role = computed(() => teachingRoleOf(session.user?.permissions ?? []))
const detail = ref<HomeworkDetail | null>(null)
const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')

const segments = computed(() => (detail.value ? buildPrecutSegments(detail.value.document) : []))
const reasoningText = computed(() =>
  detail.value
    ? detail.value.document.fullText.slice(
        detail.value.document.reasoningStart,
        detail.value.document.reasoningEnd,
      )
    : '',
)

function typeLabel(type: HomeworkType): string {
  return type === 'element' ? '命题标注作业' : '关系标注作业'
}

async function load() {
  if (role.value !== 'teacher') return
  state.value = 'loading'
  errorMessage.value = ''
  try {
    detail.value = await loadHomeworkDetail(props.homeworkId, 'teacher', session.accessToken)
    state.value = 'ready'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '无法加载作业与参考答案'
    state.value = 'error'
  }
}

onMounted(load)
watch(() => props.homeworkId, load)
</script>

<template>
  <section class="stage-page teaching-page" aria-labelledby="homework-detail-title">
    <RouterLink class="stage-back" to="/homework">← 返回作业列表</RouterLink>

    <template v-if="role !== 'teacher'">
      <PageState
        kind="error"
        title="当前身份不能查看教师参考答案"
        description="参考答案仅对发布该作业的教师可见；学生提交前看不到参考答案。"
      />
    </template>

    <PageState v-else-if="state === 'loading'" kind="loading" title="正在加载作业与参考答案…" />
    <PageState
      v-else-if="state === 'error'"
      kind="error"
      title="作业加载失败"
      :description="errorMessage"
      @retry="load"
    />

    <template v-else-if="detail">
      <header class="stage-page-head teaching-page-head">
        <div>
          <p class="stage-eyebrow">{{ typeLabel(detail.type) }} · REFERENCE VIEW</p>
          <h1 id="homework-detail-title">{{ detail.title }}</h1>
          <p>
            {{ detail.guide.name }} · {{ detail.guide.version }} · 发布于 {{ detail.createdAt }}
          </p>
        </div>
        <div class="teaching-head-actions">
          <RouterLink
            class="stage-button is-primary is-small"
            :to="{ name: 'homework-stats', params: { homeworkId: detail.id } }"
          >
            查看统计
          </RouterLink>
        </div>
      </header>

      <section class="teaching-panel" aria-labelledby="detail-document-title">
        <div class="teaching-panel-head">
          <div>
            <p class="stage-eyebrow">DOCUMENT</p>
            <h2 id="detail-document-title">题目文书与预切片段</h2>
          </div>
          <span class="stage-hint">
            裁判理由范围 {{ detail.document.reasoningStart }}–{{ detail.document.reasoningEnd }}
          </span>
        </div>
        <p class="teaching-doc-name">{{ detail.document.name }}</p>
        <p class="teaching-reasoning-text">{{ reasoningText }}</p>
        <div v-if="detail.type === 'relation'" class="teaching-segment-list" aria-label="预切片段">
          <span v-for="segment in segments" :key="segment.key" class="teaching-segment is-static">
            <small>{{ segment.index + 1 }}</small>{{ segment.text }}
          </span>
        </div>
      </section>

      <section class="teaching-panel" aria-labelledby="detail-answer-title">
        <div class="teaching-panel-head">
          <div>
            <p class="stage-eyebrow">REFERENCE ANSWER</p>
            <h2 id="detail-answer-title">参考答案（只读）</h2>
          </div>
          <span class="stage-hint">发布后不可修改；学生提交前不会看到这里的参考答案</span>
        </div>

        <template v-if="detail.referenceAnswer">
          <RelationAnswerEditor
            v-if="detail.type === 'relation'"
            :elements="detail.referenceAnswer.elements"
            :full-text="detail.document.fullText"
            :model-value="detail.referenceAnswer.relations"
            readonly
          />
          <ElementAnswerEditor
            v-else
            :segments="segments"
            :full-text="detail.document.fullText"
            :model-value="detail.referenceAnswer.elements"
            readonly
          />
        </template>
      </section>
    </template>
  </section>
</template>

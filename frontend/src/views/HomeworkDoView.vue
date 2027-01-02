<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import ElementAnswerEditor from '@/components/ElementAnswerEditor.vue'
import PageState from '@/components/PageState.vue'
import RelationAnswerEditor from '@/components/RelationAnswerEditor.vue'
import { loadHomeworkDetail, submitHomework } from '@/api/teaching'
import {
  buildPrecutSegments,
  requiresSubType,
  teachingRoleOf,
  type HomeworkDetail,
  type HomeworkType,
  type TeachingElement,
  type TeachingRelation,
} from '@/domain/teaching'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{ homeworkId: string }>()
const session = useSessionStore()
const router = useRouter()
const role = computed(() => teachingRoleOf(session.user?.permissions ?? []))
const detail = ref<HomeworkDetail | null>(null)
const state = ref<'loading' | 'ready' | 'error' | 'submitted'>('loading')
const errorMessage = ref('')
const elements = ref<TeachingElement[]>([])
const relations = ref<TeachingRelation[]>([])
const submitError = ref('')
const submitting = ref(false)
const requestId = ref(newRequestId())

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

function newRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

async function load() {
  if (role.value !== 'student') return
  requestId.value = newRequestId()
  state.value = 'loading'
  errorMessage.value = ''
  try {
    const data = await loadHomeworkDetail(props.homeworkId, 'student', session.accessToken)
    if (data.submitted) {
      state.value = 'submitted'
      return
    }
    detail.value = data
    elements.value = []
    relations.value = []
    submitError.value = ''
    state.value = 'ready'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '无法加载作业，请稍后重试'
    state.value = 'error'
  }
}

function validate(): string {
  if (!detail.value) return '作业尚未加载。'
  if (detail.value.type === 'element') {
    if (!elements.value.length) return '请至少标注一个要素后再提交。'
    for (const [index, element] of elements.value.entries()) {
      if (!element.primaryTag) return `要素 P${index + 1} 尚未选择一级标签。`
      if (requiresSubType(element.primaryTag) && !element.subType) {
        return `要素 P${index + 1} 的 ${element.primaryTag} 还需要选择二级子类型。`
      }
    }
  } else if (!relations.value.length) {
    return '请至少建立一条关系后再提交。'
  }
  return ''
}

async function submit() {
  if (submitting.value || !detail.value) return
  const message = validate()
  if (message) {
    submitError.value = message
    return
  }
  submitError.value = ''
  submitting.value = true
  try {
    await submitHomework(
      props.homeworkId,
      {
        requestId: requestId.value,
        answer: {
          elements: detail.value.type === 'relation' ? (detail.value.elements ?? []) : elements.value,
          relations: detail.value.type === 'relation' ? relations.value : [],
        },
      },
      session.accessToken,
    )
    await router.push({ name: 'homework-result', params: { homeworkId: props.homeworkId } })
  } catch (error) {
    submitError.value = error instanceof Error ? error.message : '提交失败，请保留作答后重试'
  } finally {
    submitting.value = false
  }
}

onMounted(load)
watch(() => props.homeworkId, load)
</script>

<template>
  <section class="stage-page teaching-page" aria-labelledby="homework-do-title">
    <RouterLink class="stage-back" to="/homework">← 返回作业列表</RouterLink>

    <template v-if="role !== 'student'">
      <PageState
        kind="error"
        title="当前身份不能作答学生作业"
        description="只有具有学生权限位的用户可以进入做作业页面。"
      />
    </template>

    <PageState v-else-if="state === 'loading'" kind="loading" title="正在加载作业与预切片段…" />
    <PageState
      v-else-if="state === 'error'"
      kind="error"
      title="作业加载失败或不可用"
      :description="errorMessage"
      @retry="load"
    />
    <PageState
      v-else-if="state === 'submitted'"
      kind="empty"
      title="这份作业已经提交"
      description="同一作业只能成功提交一次，作答不可修改。可以查看结果与参考答案。"
    >
      <RouterLink
        class="stage-button is-primary is-small"
        :to="{ name: 'homework-result', params: { homeworkId: props.homeworkId } }"
      >
        查看结果
      </RouterLink>
    </PageState>

    <template v-else-if="detail">
      <header class="stage-page-head teaching-page-head">
        <div>
          <p class="stage-eyebrow">{{ typeLabel(detail.type) }} · YOUR TURN</p>
          <h1 id="homework-do-title">{{ detail.title }}</h1>
          <p>{{ detail.guide.name }} · {{ detail.guide.version }} · 提交后立即显示参考答案与差异</p>
        </div>
      </header>

      <p class="stage-alert is-warning teaching-single-submit" role="status">
        每份作业只可提交一次；提交后作答不可修改，参考答案将在提交后显示。当前身份无 AI 辅助入口。
      </p>

      <section class="teaching-panel" aria-labelledby="homework-question-title">
        <div class="teaching-panel-head">
          <div>
            <p class="stage-eyebrow">TASK</p>
            <h2 id="homework-question-title">题目与预切片段</h2>
          </div>
          <span class="stage-hint">
            {{
              detail.type === 'element'
                ? '在预切片段上组成要素并分配标签；不需要覆盖全部原文'
                : '教师指定的要素只读；你只在要素上建立关系'
            }}
          </span>
        </div>
        <p class="teaching-doc-name">{{ detail.document.name }}</p>
        <p class="teaching-reasoning-text">{{ reasoningText }}</p>
      </section>

      <section class="teaching-panel" aria-labelledby="homework-answer-title">
        <div class="teaching-panel-head">
          <div>
            <p class="stage-eyebrow">YOUR ANSWER</p>
            <h2 id="homework-answer-title">我的作答</h2>
          </div>
        </div>

        <ElementAnswerEditor
          v-if="detail.type === 'element'"
          v-model="elements"
          :segments="segments"
          :full-text="detail.document.fullText"
        />
        <RelationAnswerEditor
          v-else
          v-model="relations"
          :elements="detail.elements ?? []"
          :full-text="detail.document.fullText"
        />
      </section>

      <p v-if="submitError" class="stage-alert is-error" role="alert" data-testid="submit-error">
        {{ submitError }}
      </p>

      <footer class="teaching-form-actions">
        <RouterLink class="stage-button is-quiet" to="/homework">暂不提交</RouterLink>
        <button
          type="button"
          class="stage-button is-primary"
          data-testid="submit-homework"
          :disabled="submitting"
          aria-describedby="homework-single-submit-note"
          @click="submit"
        >
          {{ submitting ? '提交中…' : '提交作业' }}
        </button>
      </footer>
      <p id="homework-single-submit-note" class="stage-hint teaching-submit-note">
        提交成功后进入结果页，不可再次修改或重复提交。
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import PageState from '@/components/PageState.vue'
import { ApiRequestError } from '@/api/errors'
import { listAdjudicationComments, type AdjudicationComment } from '@/api/adjudications'
import { getElementMine, getRelationMine, type ElementMineResponse, type RelationMineResponse } from '@/api/annotations'
import { relationExpressions } from '@/domain/annotation'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{ taskId: string; adjudicationId: string }>()
const route = useRoute()
const session = useSessionStore()

const comments = ref<AdjudicationComment[]>([])
const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const elementOrdinals = ref<Record<string, string>>({})
const relationTexts = ref<Record<string, string>>({})
let loadSequence = 0

const stageText = computed(() => {
  const stage = route.query.stage
  if (stage === 'cutting') return '切割阶段'
  if (stage === 'element') return '要素阶段'
  if (stage === 'relation') return '关系阶段'
  return '当前阶段'
})

function commentTypeLabel(type: string): string {
  if (type === 'version') return '整份结果'
  if (type === 'diffItem') return '差异项'
  if (type === 'element') return '要素'
  if (type === 'relation') return '关系'
  if (type === 'unit') return '切割单元'
  return type
}

function formatDateTime(value: string): string {
  return value.replace('T', ' ').slice(0, 16)
}

function targetLabel(comment: AdjudicationComment): string {
  if (comment.targetType === 'element') {
    const ordinal = elementOrdinals.value[comment.targetRef]
    return ordinal ? `${ordinal}（${comment.targetRef}）` : comment.targetRef
  }
  if (comment.targetType === 'relation') {
    const expression = relationTexts.value[comment.targetRef]
    return expression ? `${expression}（${comment.targetRef}）` : comment.targetRef
  }
  return comment.targetRef
}

/** 将批注目标中的要素/关系标识映射为 Pn/表达式；映射失败不影响批注正文展示。 */
async function loadTargetLabels() {
  const stage = route.query.stage
  const docId = typeof route.query.docId === 'string' ? route.query.docId : ''
  if (!docId || (stage !== 'element' && stage !== 'relation')) return
  try {
    if (stage === 'element') {
      const mine: ElementMineResponse = await getElementMine(props.taskId, docId, session.accessToken)
      const elements = mine.elements ?? []
      elementOrdinals.value = Object.fromEntries(
        elements.map((element) => [element.key, `P${element.seq}`]),
      )
      return
    }
    const mine: RelationMineResponse = await getRelationMine(props.taskId, docId, session.accessToken)
    const elements = mine.elements ?? []
    elementOrdinals.value = Object.fromEntries(
      elements.map((element) => [element.key, `P${element.seq}`]),
    )
    const relations = mine.draft?.relations ?? mine.currentVersion?.relations ?? []
    const expressions = relationExpressions(relations, elements)
    relationTexts.value = Object.fromEntries(
      relations.map((relation) => [
        relation.key,
        expressions.get(relation.key) ?? relation.key,
      ]),
    )
  } catch {
    // 当前账号可能不是该阶段标注员或阶段已变化；此时仅展示原始批注目标标识。
  }
}

function messageForLoadError(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return '登录已失效，请重新登录。'
    if (error.status === 403) return '当前账号无权查看这条裁定记录的批注（仅被打回标注员、原裁定者或移交专家可读）。'
    if (error.status === 404) return '裁定记录不存在或已被移除。'
    return error.message
  }
  return error instanceof Error ? error.message : '无法加载批注，请稍后重试。'
}

async function load() {
  const sequence = ++loadSequence
  state.value = 'loading'
  errorMessage.value = ''
  try {
    const result = await listAdjudicationComments(props.adjudicationId, session.accessToken)
    if (sequence !== loadSequence) return
    comments.value = result.comments
    state.value = 'ready'
    void loadTargetLabels()
  } catch (error) {
    if (sequence !== loadSequence) return
    errorMessage.value = messageForLoadError(error)
    state.value = 'error'
  }
}

watch(
  () => [props.adjudicationId],
  () => void load(),
)
onMounted(() => void load())
</script>

<template>
  <section class="stage-page adj-page adj-comments-page" aria-labelledby="adj-comments-page-title">
    <RouterLink class="stage-back" to="/my-tasks">← 返回我的任务</RouterLink>

    <header class="adj-head">
      <div>
        <p class="stage-eyebrow">REJECTION COMMENTS</p>
        <h1 id="adj-comments-page-title">打回批注</h1>
        <p class="adj-head-meta">
          <span class="stage-chip">{{ stageText }}</span>
          <span>已打回（待重新标注）</span>
        </p>
      </div>
    </header>

    <p class="adj-note">
      下列批注来自最近一次全部打回，请据此修改后重新提交。批注在重新提交后仍可查看，不阻断提交；采纳流程不会展示裁定过程信息。
    </p>

    <PageState v-if="state === 'loading'" kind="loading" title="正在加载批注…" />
    <PageState
      v-else-if="state === 'error'"
      kind="error"
      title="批注加载失败"
      :description="errorMessage"
      @retry="load"
    />
    <PageState
      v-else-if="comments.length === 0"
      kind="empty"
      title="本次打回未附批注"
      description="裁定者没有填写批注；你仍可返回“我的任务”重新标注并提交。"
    >
      <RouterLink class="stage-button is-secondary is-small" to="/my-tasks">返回我的任务</RouterLink>
    </PageState>

    <template v-else>
      <section class="adj-card" aria-labelledby="adj-comments-list-title">
        <h2 id="adj-comments-list-title">批注列表（{{ comments.length }} 条）</h2>
        <ul class="adj-comment-list" data-testid="comment-list">
          <li
            v-for="comment in comments"
            :key="comment.id"
            :data-comment-id="comment.id"
            :data-target-type="comment.targetType"
            :data-target-ref="comment.targetRef"
          >
            <div class="adj-comment-head">
              <span class="stage-chip">{{ commentTypeLabel(comment.targetType) }}</span>
              <code>{{ targetLabel(comment) }}</code>
              <span class="stage-hint">{{ comment.authorName }} · {{ formatDateTime(comment.createdAt) }}</span>
            </div>
            <p>{{ comment.text }}</p>
          </li>
        </ul>
      </section>

      <footer class="adj-action-row">
        <RouterLink class="stage-button is-primary" to="/my-tasks">返回我的任务重新标注</RouterLink>
      </footer>
    </template>
  </section>
</template>

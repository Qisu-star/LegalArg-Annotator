<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ArgumentDiagram from '@/components/ArgumentDiagram.vue'
import PageState from '@/components/PageState.vue'
import { ApiRequestError } from '@/api/errors'
import {
  getRelationMine,
  saveRelationDraft,
  submitRelation,
  type RelationMineResponse,
} from '@/api/annotations'
import { useSessionStore } from '@/stores/session'
import {
  cascadeDeleteKeys,
  cloneRelations,
  elementTagLabel,
  nextRelationKey,
  RELATION_RULES,
  RELATION_TYPES,
  relationDependents,
  relationDisplayList,
  relationExpressions,
  relationRuleHint,
  relationTypeName,
  sortElementsBySeq,
  validateRelations,
  type AnnotationRelation,
  type RelationKind,
  type RelationOperand,
  type StageElement,
} from '@/domain/annotation'
import type { DiagramLayout } from '@/domain/diagram'

type LoadState = 'loading' | 'ready' | 'error'
type SaveState = 'idle' | 'saving' | 'saved' | 'error'
type OperandKind = 'element' | 'relation'

interface RelationSnapshot {
  relations: AnnotationRelation[]
  layout: DiagramLayout | null
}

interface PendingDelete {
  key: string
  expression: string
  dependents: Array<{ key: string; expression: string }>
}

const AUTOSAVE_DELAY_MS = 5000

const props = defineProps<{ taskId: string; docId: string }>()
const session = useSessionStore()

const mine = ref<RelationMineResponse | null>(null)
const loadState = ref<LoadState>('loading')
const loadError = ref('')
const relations = ref<AnnotationRelation[]>([])
const layout = ref<DiagramLayout | null>(null)
const basket = ref<RelationOperand[]>([])
const relationKind = ref<RelationKind>('S')
const builderError = ref('')
const pendingDeleteKey = ref<string | null>(null)
const past = ref<RelationSnapshot[]>([])
const future = ref<RelationSnapshot[]>([])
const dirty = ref(false)
const savingDraft = ref(false)
const saveState = ref<SaveState>('idle')
const saveError = ref('')
const submitting = ref(false)
const submitError = ref('')
const submitNotice = ref('')
const pendingRequestId = ref<string | null>(null)
let autosaveTimer: ReturnType<typeof setTimeout> | null = null
let loadSequence = 0

const document = computed(() => mine.value?.document ?? null)
const elements = computed(() => sortElementsBySeq(mine.value?.elements ?? []))
const elementByKey = computed(
  () => new Map(elements.value.map((element) => [element.key, element])),
)
const isWritable = computed(() => Boolean(mine.value?.writable) && !mine.value?.locked)
const isLocked = computed(() => Boolean(mine.value?.locked))
const stageStatusText = computed(() => {
  switch (mine.value?.stageStatus) {
    case 'annotating':
      return '标注中'
    case 'pending_adjudication':
      return '待裁定 · 仍可修改提交'
    case 'adjudicating':
      return '裁定中 · 已锁定'
    case 'completed':
      return '已完成'
    default:
      return ''
  }
})
const stageBadgeClass = computed(() => {
  if (isLocked.value || mine.value?.stageStatus === 'completed') return 'is-neutral'
  if (mine.value?.stageStatus === 'pending_adjudication') return 'is-success'
  return 'is-progress'
})

const diagramElements = computed(() =>
  elements.value.map((element) => ({ key: element.key, seq: element.seq })),
)
const expressionMap = computed(() => relationExpressions(relations.value, elements.value))
const displayList = computed(() => relationDisplayList(relations.value, elements.value))
const relationIssues = computed(() => validateRelations(relations.value, elements.value))
const canSubmit = computed(() => relationIssues.value.length === 0)
const canUndo = computed(() => past.value.length > 0)
const canRedo = computed(() => future.value.length > 0)
const kindHint = computed(() => relationRuleHint(relationKind.value))
const submitTitle = computed(() =>
  canSubmit.value ? '提交当前关系标注' : (relationIssues.value[0] ?? ''),
)
const pendingDelete = computed<PendingDelete | null>(() => {
  const key = pendingDeleteKey.value
  if (!key) return null
  if (!relations.value.some((relation) => relation.key === key)) return null
  const displayByKey = new Map(displayList.value.map((item) => [item.key, item]))
  const dependents = relationDependents(relations.value, key).map((relation) => ({
    key: relation.key,
    expression: displayByKey.get(relation.key)?.expression ?? relation.key,
  }))
  return {
    key,
    expression: displayByKey.get(key)?.expression ?? key,
    dependents,
  }
})

const saveStatusText = computed(() => {
  if (!isWritable.value) return '当前阶段只读'
  if (savingDraft.value || saveState.value === 'saving') return '正在保存草稿…'
  if (saveState.value === 'saved') return '草稿已保存，可稍后继续'
  if (saveState.value === 'error') return '草稿尚未保存，请查看提示后重试'
  return dirty.value ? '有未保存的修改，将在停止编辑约 5 秒后自动保存' : '尚未修改草稿'
})

function cloneLayout(source: DiagramLayout | null | undefined): DiagramLayout | null {
  if (!source) return null
  return JSON.parse(JSON.stringify(source)) as DiagramLayout
}

function relationsEqual(
  left: ReadonlyArray<AnnotationRelation>,
  right: ReadonlyArray<AnnotationRelation>,
): boolean {
  if (left.length !== right.length) return false
  return left.every((relation, index) => {
    const other = right[index]
    if (!other || relation.key !== other.key || relation.kind !== other.kind) return false
    if (relation.operands.length !== other.operands.length) return false
    return relation.operands.every(
      (operand, operandIndex) =>
        operand.kind === other.operands[operandIndex].kind &&
        operand.key === other.operands[operandIndex].key,
    )
  })
}

function layoutEqual(left: DiagramLayout | null, right: DiagramLayout | null): boolean {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null)
}

/**
 * 提交成功后服务端可能仍保留更早的草稿；只有草稿晚于当前有效版本时，
 * 才代表提交后的新编辑，否则以当前有效版本为准。时间缺失时保守采用草稿。
 */
function isDraftNewerThanVersion(data: RelationMineResponse): boolean {
  if (!data.draft) return false
  if (!data.currentVersion) return true
  const draftAt = Date.parse(data.draft.updatedAt)
  const versionAt = Date.parse(data.currentVersion.submittedAt)
  if (Number.isNaN(draftAt) || Number.isNaN(versionAt)) return true
  return draftAt > versionAt
}

function initialSnapshot(data: RelationMineResponse): RelationSnapshot {
  if (isDraftNewerThanVersion(data)) {
    return {
      relations: data.draft?.relations ?? [],
      layout: data.draft?.layout ?? null,
    }
  }
  if (data.currentVersion) {
    return {
      relations: data.currentVersion.relations,
      layout: data.currentVersion.layout ?? null,
    }
  }
  return { relations: [], layout: null }
}

function elementText(element: StageElement): string {
  return document.value ? document.value.fullText.slice(element.start, element.end) : ''
}

function elementLabel(element: StageElement): string {
  return elementTagLabel(element.primaryTag ?? null, element.subType ?? null)
}

function operandText(operand: RelationOperand): string {
  if (operand.kind === 'element') {
    const element = elementByKey.value.get(operand.key)
    return element ? `P${element.seq}` : `未知要素（${operand.key}）`
  }
  return expressionMap.value.get(operand.key) ?? `未知关系（${operand.key}）`
}

function relationOperandsText(key: string): string {
  const relation = relations.value.find((candidate) => candidate.key === key)
  return relation ? relation.operands.map((operand) => operandText(operand)).join('、') : ''
}

function deleteConfirmText(pending: PendingDelete): string {
  const dependents = pending.dependents.map((dependent) => dependent.expression).join('、')
  return `删除 ${pending.expression} 将同时删除 ${pending.dependents.length} 条引用它的关系：${dependents}`
}

function isInBasket(kind: OperandKind, key: string): boolean {
  return basket.value.some((operand) => operand.kind === kind && operand.key === key)
}

function toggleOperand(kind: OperandKind, key: string) {
  if (!isWritable.value) return
  builderError.value = ''
  const existing = basket.value.findIndex(
    (operand) => operand.kind === kind && operand.key === key,
  )
  if (existing >= 0) {
    basket.value = basket.value.filter((_, index) => index !== existing)
    return
  }
  basket.value = [...basket.value, { kind, key }]
}

function removeBasketOperand(index: number) {
  if (!isWritable.value) return
  builderError.value = ''
  basket.value = basket.value.filter((_, position) => position !== index)
}

function pruneBasket() {
  const elementKeys = new Set(elements.value.map((element) => element.key))
  const relationKeys = new Set(relations.value.map((relation) => relation.key))
  basket.value = basket.value.filter((operand) =>
    operand.kind === 'element' ? elementKeys.has(operand.key) : relationKeys.has(operand.key),
  )
}

function chooseKind(kind: RelationKind) {
  if (!isWritable.value) return
  relationKind.value = kind
  builderError.value = ''
}

function candidateIssue(candidate: AnnotationRelation): string | null {
  const rule = RELATION_RULES[candidate.kind]
  const count = candidate.operands.length
  const label = `${candidate.kind} ${relationTypeName(candidate.kind)}`
  if (rule.exact !== undefined && count !== rule.exact) {
    return `${label} 必须恰好选择 ${rule.exact} 个操作数，当前已选 ${count} 个。`
  }
  if (rule.min !== undefined && count < rule.min) {
    return `${label} 至少需要选择 ${rule.min} 个操作数，当前已选 ${count} 个。`
  }
  const seen = new Set<string>()
  for (const operand of candidate.operands) {
    const id = `${operand.kind}:${operand.key}`
    if (seen.has(id)) {
      return `操作数不能重复：${operandText(operand)} 已在操作数篮中，请先移除重复项。`
    }
    seen.add(id)
  }
  return null
}

function addRelation() {
  if (!isWritable.value) return
  builderError.value = ''
  if (!basket.value.length) {
    builderError.value = '操作数篮为空：请先点击要素或已建关系，将其加入操作数篮。'
    return
  }
  const candidate: AnnotationRelation = {
    key: nextRelationKey(relations.value.map((relation) => relation.key)),
    kind: relationKind.value,
    operands: basket.value.map((operand) => ({ kind: operand.kind, key: operand.key })),
  }
  const localIssue = candidateIssue(candidate)
  if (localIssue) {
    builderError.value = localIssue
    return
  }
  const issues = validateRelations([...relations.value, candidate], elements.value)
  if (issues.length) {
    builderError.value = issues[0]
    return
  }
  pushHistory()
  relations.value = [...relations.value, candidate]
  basket.value = []
  builderError.value = ''
  pendingDeleteKey.value = null
  markDirty()
}

function deleteRelationNow(key: string) {
  const doomed = new Set(cascadeDeleteKeys(relations.value, key))
  if (!doomed.has(key)) return
  pushHistory()
  relations.value = relations.value.filter((relation) => !doomed.has(relation.key))
  basket.value = basket.value.filter(
    (operand) => operand.kind !== 'relation' || !doomed.has(operand.key),
  )
  pendingDeleteKey.value = null
  markDirty()
}

function requestDelete(key: string) {
  if (!isWritable.value) return
  builderError.value = ''
  const dependents = relationDependents(relations.value, key)
  if (!dependents.length) {
    deleteRelationNow(key)
    return
  }
  pendingDeleteKey.value = key
}

function confirmDelete() {
  if (!isWritable.value) return
  const pending = pendingDelete.value
  if (!pending) return
  deleteRelationNow(pending.key)
}

function cancelDelete() {
  pendingDeleteKey.value = null
}

function snapshot(): RelationSnapshot {
  return { relations: cloneRelations(relations.value), layout: cloneLayout(layout.value) }
}

function pushHistory() {
  past.value = [...past.value.slice(-49), snapshot()]
  future.value = []
}

function applySnapshot(next: RelationSnapshot) {
  relations.value = cloneRelations(next.relations)
  layout.value = cloneLayout(next.layout)
}

function restoreTransientState() {
  pendingDeleteKey.value = null
  pruneBasket()
}

function undo() {
  if (!isWritable.value || !past.value.length) return
  const previous = past.value[past.value.length - 1]
  past.value = past.value.slice(0, -1)
  future.value = [...future.value, snapshot()].slice(-50)
  applySnapshot(previous)
  restoreTransientState()
  markDirty()
}

function redo() {
  if (!isWritable.value || !future.value.length) return
  const next = future.value[future.value.length - 1]
  future.value = future.value.slice(0, -1)
  past.value = [...past.value.slice(-49), snapshot()]
  applySnapshot(next)
  restoreTransientState()
  markDirty()
}

function onDiagramLayoutUpdate(next: DiagramLayout) {
  if (!isWritable.value) return
  pushHistory()
  layout.value = cloneLayout(next) ?? { nodes: {} }
  builderError.value = ''
  markDirty()
}

function clearAutosave() {
  if (autosaveTimer) {
    clearTimeout(autosaveTimer)
    autosaveTimer = null
  }
}

function scheduleAutosave() {
  clearAutosave()
  if (!isWritable.value) return
  autosaveTimer = setTimeout(() => {
    autosaveTimer = null
    if (dirty.value && isWritable.value) void persistDraft()
  }, AUTOSAVE_DELAY_MS)
}

function markDirty() {
  if (!isWritable.value) return
  dirty.value = true
  pendingRequestId.value = null
  submitNotice.value = ''
  submitError.value = ''
  scheduleAutosave()
}

async function persistDraft(): Promise<boolean> {
  if (!isWritable.value || savingDraft.value) return false
  clearAutosave()
  const payloadRelations = cloneRelations(relations.value)
  const payloadLayout = cloneLayout(layout.value)
  savingDraft.value = true
  saveState.value = 'saving'
  saveError.value = ''
  try {
    const response = await saveRelationDraft(
      props.taskId,
      props.docId,
      session.accessToken,
      payloadRelations,
      payloadLayout,
    )
    if (mine.value) {
      mine.value = {
        ...mine.value,
        draft: {
          relations: cloneRelations(payloadRelations),
          layout: cloneLayout(payloadLayout),
          updatedAt: response.updatedAt,
        },
      }
    }
    if (
      relationsEqual(relations.value, payloadRelations) &&
      layoutEqual(layout.value, payloadLayout)
    ) {
      dirty.value = false
      saveState.value = 'saved'
    } else {
      saveState.value = 'idle'
      scheduleAutosave()
    }
    return true
  } catch (error) {
    saveState.value = 'error'
    if (error instanceof ApiRequestError && error.code === 'STAGE_LOCKED') {
      if (mine.value) mine.value = { ...mine.value, locked: true, writable: false }
      clearAutosave()
      saveError.value = '当前阶段已进入裁定并锁定，标注内容只读；未保存的修改无法再写入。'
    } else {
      saveError.value =
        error instanceof Error && error.message ? error.message : '草稿保存失败，请稍后重试。'
    }
    return false
  } finally {
    savingDraft.value = false
  }
}

function newRequestId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
  } catch {
    // fall through
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

async function submit() {
  if (!isWritable.value || submitting.value) return
  submitError.value = ''
  submitNotice.value = ''
  if (!canSubmit.value) {
    submitError.value = relationIssues.value[0] ?? '当前关系存在校验问题，暂不可提交。'
    return
  }
  submitting.value = true
  clearAutosave()
  basket.value = []
  pendingDeleteKey.value = null
  const payloadRelations = cloneRelations(relations.value)
  const payloadLayout = cloneLayout(layout.value)
  const requestId = pendingRequestId.value ?? newRequestId()
  pendingRequestId.value = requestId
  try {
    const response = await submitRelation(
      props.taskId,
      props.docId,
      session.accessToken,
      requestId,
      payloadRelations,
      payloadLayout,
    )
    if (mine.value) {
      mine.value = {
        ...mine.value,
        stageStatus: response.stageStatus,
        currentVersion: {
          id: response.versionId,
          submittedAt: response.submittedAt,
          relations: payloadRelations,
          layout: payloadLayout,
        },
      }
    }
    past.value = []
    future.value = []
    dirty.value = false
    pendingRequestId.value = null
    saveState.value = 'saved'
    saveError.value = ''
    submitError.value = ''
    submitNotice.value = `提交成功：已生成新版本，当前状态为“${stageStatusText.value || response.stageStatus}”。`
  } catch (error) {
    if (error instanceof ApiRequestError) {
      if (error.code === 'STAGE_LOCKED') {
        if (mine.value) mine.value = { ...mine.value, locked: true, writable: false }
        clearAutosave()
        submitError.value = '当前阶段已进入裁定并锁定，标注内容只读。'
      } else if (error.code === 'STAGE_MISMATCH') {
        submitError.value = '当前阶段已变化，请返回我的任务后重新进入。'
      } else {
        submitError.value = error.message
      }
    } else {
      submitError.value = error instanceof Error ? error.message : '提交失败，请稍后重试。'
    }
  } finally {
    submitting.value = false
  }
}

function messageForLoadError(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return '登录已失效，请重新登录。'
    if (error.status === 403) return '当前账号不是本任务的标注员，无法访问这份工作台。'
    if (error.status === 404) return '任务或文书不存在。'
    if (error.code === 'STAGE_MISMATCH') {
      return '当前文书尚未进入关系阶段，或统一要素版本尚未确认。'
    }
    return error.message
  }
  return error instanceof Error ? error.message : '无法加载关系工作台，请稍后重试。'
}

function resetViewState() {
  past.value = []
  future.value = []
  basket.value = []
  relationKind.value = 'S'
  builderError.value = ''
  pendingDeleteKey.value = null
  dirty.value = false
  savingDraft.value = false
  submitting.value = false
  pendingRequestId.value = null
  saveState.value = 'idle'
  saveError.value = ''
  submitError.value = ''
  submitNotice.value = ''
}

async function loadMine() {
  const sequence = ++loadSequence
  loadState.value = 'loading'
  loadError.value = ''
  mine.value = null
  relations.value = []
  layout.value = null
  clearAutosave()
  resetViewState()
  try {
    const data = await getRelationMine(props.taskId, props.docId, session.accessToken)
    if (sequence !== loadSequence) return
    const ordered = sortElementsBySeq(data.elements)
    mine.value = { ...data, elements: ordered }
    const source = initialSnapshot(data)
    relations.value = cloneRelations(source.relations)
    layout.value = cloneLayout(source.layout)
    loadState.value = 'ready'
  } catch (error) {
    if (sequence !== loadSequence) return
    loadError.value = messageForLoadError(error)
    loadState.value = 'error'
  }
}

watch(
  () => [props.taskId, props.docId],
  () => {
    void loadMine()
  },
)

onMounted(() => {
  void loadMine()
})

onBeforeUnmount(() => {
  clearAutosave()
})

function formatDateTime(value: string): string {
  return value.replace('T', ' ').slice(0, 16)
}
</script>

<template>
  <section class="stage-page aw-page" aria-labelledby="relation-title">
    <RouterLink class="stage-back" to="/my-tasks">← 返回我的任务</RouterLink>

    <PageState v-if="loadState === 'loading'" kind="loading" title="正在载入统一要素与关系…" />
    <PageState
      v-else-if="loadState === 'error'"
      kind="error"
      title="关系工作台加载失败"
      :description="loadError"
      @retry="loadMine"
    />

    <template v-else-if="mine && document">
      <header class="aw-head">
        <div>
          <p class="stage-eyebrow">RELATION WORKBENCH</p>
          <h1 id="relation-title">{{ document.name }}</h1>
          <p class="aw-head-meta">
            <span>关系阶段</span>
            <span class="stage-badge" :class="stageBadgeClass">{{ stageStatusText }}</span>
            <span v-if="mine.currentVersion">
              当前有效版本：{{ formatDateTime(mine.currentVersion.submittedAt) }}
            </span>
            <span v-else>尚未提交有效版本</span>
          </p>
        </div>
        <p class="aw-head-note">
          要素与标签来自已确认的统一要素版本，本阶段只读；请用操作数篮建立 S、A、J、M、I 关系及其嵌套表达式。
        </p>
      </header>

      <p v-if="isLocked" class="stage-alert is-warning aw-banner" role="status">
        当前阶段正在裁定，标注已锁定；页面只读，保存和提交已禁用。
      </p>
      <p v-else-if="!mine.writable" class="stage-alert is-warning aw-banner" role="status">
        当前阶段不可写，页面只读。请返回“我的任务”查看当前状态。
      </p>
      <p v-if="submitNotice" class="stage-alert is-success aw-banner" role="status">
        {{ submitNotice }}
      </p>
      <p
        v-if="submitError"
        class="stage-alert is-error aw-banner"
        role="alert"
        data-testid="relation-submit-error"
      >
        {{ submitError }}
      </p>

      <PageState
        v-if="!mine.elements.length"
        kind="empty"
        title="暂无可建立关系的统一要素"
        description="当前文书尚未形成已确认的统一要素版本，或关系阶段尚未开放。请返回“我的任务”查看当前状态。"
      />

      <div v-else class="aw-layout">
        <div class="aw-main">
          <div class="aw-toolbar" role="toolbar" aria-label="关系标注操作">
            <div class="aw-toolbar-group">
              <button
                type="button"
                class="aw-tool"
                data-testid="undo-relation"
                :disabled="!isWritable || !canUndo"
                title="撤销上一步关系或布局修改"
                @click="undo"
              >
                ↶ 撤销
              </button>
              <button
                type="button"
                class="aw-tool"
                data-testid="redo-relation"
                :disabled="!isWritable || !canRedo"
                title="重做"
                @click="redo"
              >
                ↷ 重做
              </button>
            </div>
            <div class="aw-toolbar-group aw-toolbar-actions">
              <button
                type="button"
                class="stage-button is-secondary is-small"
                data-testid="save-relation-draft"
                :disabled="!isWritable || !dirty || savingDraft || submitting"
                @click="persistDraft"
              >
                {{ savingDraft ? '保存中…' : '保存草稿' }}
              </button>
              <button
                type="button"
                class="stage-button is-primary is-small"
                data-testid="submit-relation"
                :disabled="!isWritable || !canSubmit || submitting || savingDraft"
                :title="submitTitle"
                @click="submit"
              >
                {{ submitting ? '提交中…' : '提交关系结果' }}
              </button>
            </div>
          </div>
          <p class="aw-save-status" :class="`is-${saveState}`" role="status">{{ saveStatusText }}</p>
          <p
            v-if="saveError"
            class="stage-alert is-warning aw-inline-alert"
            role="alert"
            data-testid="relation-save-error"
          >
            {{ saveError }}
          </p>

          <section class="aw-panel" aria-labelledby="relation-elements-title">
            <div class="aw-panel-head">
              <div>
                <p class="stage-eyebrow">ELEMENTS</p>
                <h2 id="relation-elements-title">统一要素（{{ elements.length }}）</h2>
              </div>
              <span class="stage-hint">
                要素与标签只读；点击要素可将其加入或移出操作数篮，再次点击可取消。
              </span>
            </div>
            <ol class="aw-element-list aw-element-list-compact">
              <li v-for="element in elements" :key="element.key">
                <button
                  type="button"
                  class="aw-element-item aw-element-operand"
                  :class="{ 'is-selected': isInBasket('element', element.key) }"
                  :aria-pressed="isInBasket('element', element.key)"
                  :disabled="!isWritable"
                  :data-element-operand="element.key"
                  @click="toggleOperand('element', element.key)"
                >
                  <span class="aw-element-seq">P{{ element.seq }}</span>
                  <span class="aw-element-text" :title="elementText(element)">
                    {{ elementText(element) }}
                  </span>
                  <span class="aw-element-meta">
                    <span class="aw-element-label">{{ elementLabel(element) }}</span>
                    <span class="aw-state is-annotated">要素只读</span>
                  </span>
                </button>
              </li>
            </ol>
          </section>

          <section class="aw-panel aw-builder-panel" aria-labelledby="relation-builder-title">
            <div class="aw-panel-head">
              <div>
                <p class="stage-eyebrow">BUILDER</p>
                <h2 id="relation-builder-title">建立关系</h2>
              </div>
            </div>
            <div class="aw-builder">
              <div class="aw-basket-block">
                <div class="aw-subhead">
                  <h3>操作数篮（{{ basket.length }}）</h3>
                  <span class="stage-hint">加入顺序即操作数顺序；S、A、M 的顺序即方向。</span>
                </div>
                <ol v-if="basket.length" class="aw-basket" aria-label="操作数篮">
                  <li
                    v-for="(operand, index) in basket"
                    :key="`${operand.kind}:${operand.key}`"
                    class="aw-basket-item"
                    data-basket-operand
                    :data-basket-kind="operand.kind"
                    :data-basket-key="operand.key"
                  >
                    <span class="aw-basket-order">{{ index + 1 }}</span>
                    <span class="aw-basket-text">{{ operandText(operand) }}</span>
                    <button
                      type="button"
                      class="stage-button is-quiet is-small"
                      :disabled="!isWritable"
                      :aria-label="`移除操作数 ${operandText(operand)}`"
                      @click="removeBasketOperand(index)"
                    >
                      移除
                    </button>
                  </li>
                </ol>
                <p v-else class="stage-hint aw-basket-empty">
                  操作数篮为空。点击上方要素或右侧已建关系加入操作数；再次点击可移出。
                </p>
              </div>

              <div class="aw-kind-block">
                <div class="aw-subhead">
                  <h3>关系类型</h3>
                  <span class="stage-hint">S 支持、A 反对、M 匹配恰好 2 个操作数；J 组合、I 同一至少 2 个。</span>
                </div>
                <div class="aw-kind-list" role="group" aria-label="关系类型">
                  <button
                    v-for="type in RELATION_TYPES"
                    :key="type.code"
                    type="button"
                    class="aw-kind-button"
                    :class="{ 'is-selected': relationKind === type.code }"
                    :aria-pressed="relationKind === type.code"
                    :disabled="!isWritable"
                    :data-relation-kind="type.code"
                    @click="chooseKind(type.code)"
                  >
                    <strong>{{ type.code }}</strong>
                    <span>{{ type.name }}</span>
                  </button>
                </div>
                <p class="stage-hint aw-rule-hint" role="status">{{ kindHint }}</p>
                <p
                  v-if="builderError"
                  class="stage-alert is-error aw-builder-error"
                  role="alert"
                  data-testid="relation-builder-error"
                >
                  {{ builderError }}
                </p>
                <div class="aw-builder-actions">
                  <button
                    type="button"
                    class="stage-button is-primary is-small"
                    data-testid="add-relation"
                    :disabled="!isWritable"
                    @click="addRelation"
                  >
                    建立关系
                  </button>
                  <span class="stage-hint">
                    校验通过后生成关系并清空操作数篮；已建立的关系可再次加入操作数篮形成嵌套。
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section class="aw-panel aw-diagram-panel" aria-labelledby="relation-diagram-title">
            <div class="aw-panel-head">
              <div>
                <p class="stage-eyebrow">ARGUMENT DIAGRAM</p>
                <h2 id="relation-diagram-title">关系结构图示</h2>
              </div>
              <span class="stage-hint">
                拖动节点只调整布局，不会改变关系；关系表达式以右侧列表为准。
              </span>
            </div>
            <div class="aw-diagram">
              <ArgumentDiagram
                :elements="diagramElements"
                :relations="relations"
                :layout="layout"
                :readonly="!isWritable"
                :height="360"
                aria-label="关系结构图示"
                @update:layout="onDiagramLayoutUpdate"
              />
            </div>
          </section>
        </div>

        <aside class="aw-rail" aria-label="关系校验与列表">
          <section
            class="aw-panel aw-validation"
            :class="canSubmit ? 'is-valid' : 'is-invalid'"
            aria-labelledby="relation-check-title"
          >
            <p class="stage-eyebrow">RELATION CHECK</p>
            <h2 id="relation-check-title">关系校验</h2>
            <p class="aw-check-state" role="status">
              {{
                canSubmit
                  ? '全部关系结构合法，可提交'
                  : `有 ${relationIssues.length} 项需要修正，暂不可提交`
              }}
            </p>
            <ul v-if="relationIssues.length" class="aw-issues" aria-label="关系校验问题">
              <li v-for="(issue, index) in relationIssues" :key="index">{{ issue }}</li>
            </ul>
            <p v-else class="stage-hint">
              元数、重复操作数与嵌套引用已通过浏览器侧校验；提交时服务端仍会做最终校验。
            </p>
          </section>

          <section class="aw-panel" aria-labelledby="relation-list-title">
            <div class="aw-panel-head">
              <div>
                <p class="stage-eyebrow">RELATION LIST</p>
                <h2 id="relation-list-title">关系列表（{{ relations.length }}）</h2>
              </div>
            </div>
            <p v-if="!relations.length" class="stage-hint" data-testid="relation-empty">
              还没有建立关系。选择要素或已建关系加入操作数篮后，点击“建立关系”。
            </p>
            <ol v-else class="aw-relation-list">
              <li
                v-for="(item, index) in displayList"
                :key="item.key"
                class="aw-relation-item"
                :data-relation-item="item.key"
              >
                <div class="aw-relation-row">
                  <span class="aw-relation-seq">{{ index + 1 }}</span>
                  <div class="aw-relation-body">
                    <button
                      type="button"
                      class="aw-relation-operand"
                      :class="{ 'is-basket': isInBasket('relation', item.key) }"
                      :aria-pressed="isInBasket('relation', item.key)"
                      :disabled="!isWritable"
                      :data-relation-operand="item.key"
                      :aria-label="`将关系 ${item.expression} 加入或移出操作数篮`"
                      @click="toggleOperand('relation', item.key)"
                    >
                      {{ item.expression }}
                    </button>
                    <p class="aw-relation-meta">
                      <span class="stage-badge is-neutral">{{ item.kind }} {{ item.kindName }}</span>
                      <span>操作数：{{ relationOperandsText(item.key) }}</span>
                      <span class="stage-mono">标识 {{ item.key }}</span>
                    </p>
                    <p
                      v-if="item.normalized !== item.expression"
                      class="aw-relation-normalized"
                    >
                      规范化：{{ item.normalized }}
                    </p>
                  </div>
                  <button
                    type="button"
                    class="stage-button is-quiet is-small aw-relation-remove"
                    :disabled="!isWritable"
                    :aria-label="`删除关系 ${item.expression}`"
                    :data-remove-relation="item.key"
                    @click="requestDelete(item.key)"
                  >
                    删除
                  </button>
                </div>
                <div
                  v-if="pendingDelete && pendingDelete.key === item.key"
                  class="aw-delete-confirm"
                  role="alert"
                >
                  <p class="aw-delete-text">{{ deleteConfirmText(pendingDelete) }}</p>
                  <div class="aw-delete-actions">
                    <button
                      type="button"
                      class="stage-button is-secondary is-small aw-button-danger"
                      data-testid="confirm-delete-relation"
                      @click="confirmDelete"
                    >
                      确认删除（共 {{ pendingDelete.dependents.length + 1 }} 条）
                    </button>
                    <button
                      type="button"
                      class="stage-button is-secondary is-small"
                      data-testid="cancel-delete-relation"
                      @click="cancelDelete"
                    >
                      取消
                    </button>
                  </div>
                </div>
              </li>
            </ol>
          </section>
        </aside>
      </div>
    </template>
  </section>
</template>

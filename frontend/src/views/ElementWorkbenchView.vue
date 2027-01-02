<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import PageState from '@/components/PageState.vue'
import TeachingTagPicker from '@/components/TeachingTagPicker.vue'
import { ApiRequestError } from '@/api/errors'
import {
  getElementMine,
  saveElementDraft,
  submitElement,
  type ElementMineResponse,
} from '@/api/annotations'
import { useSessionStore } from '@/stores/session'
import {
  buildElementDraftPayload,
  buildElementSubmitPayload,
  countElementStates,
  elementTagLabel,
  isElementComplete,
  labelsForSelection,
  requiresSubType,
  sortElementsBySeq,
  validateElementAssignments,
  type ElementAssignmentInput,
  type PrimaryTag,
  type StageElement,
  type SubType,
} from '@/domain/annotation'

type ElementFilter = 'all' | 'unassigned' | 'assigned'
type LoadState = 'loading' | 'ready' | 'error'
type SaveState = 'idle' | 'saving' | 'saved' | 'error'

interface TextSegment {
  key: string
  kind: 'gap' | 'element'
  text: string
  element: StageElement | null
}

const AUTOSAVE_DELAY_MS = 5000

const props = defineProps<{ taskId: string; docId: string }>()
const session = useSessionStore()

const mine = ref<ElementMineResponse | null>(null)
const loadState = ref<LoadState>('loading')
const loadError = ref('')
const assignments = ref<ElementAssignmentInput[]>([])
const selectedKey = ref<string | null>(null)
const filterMode = ref<ElementFilter>('all')
const past = ref<ElementAssignmentInput[][]>([])
const future = ref<ElementAssignmentInput[][]>([])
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

const counts = computed(() => countElementStates(assignments.value))
const validationIssues = computed(() =>
  validateElementAssignments(assignments.value, elements.value, 'submit'),
)
const submitReady = computed(() => validationIssues.value.length === 0)
const canUndo = computed(() => past.value.length > 0)
const canRedo = computed(() => future.value.length > 0)

const filterOptions = computed(() => [
  { value: 'all' as ElementFilter, label: '全部', count: elements.value.length },
  { value: 'unassigned' as ElementFilter, label: '未标注', count: counts.value.unassigned },
  {
    value: 'assigned' as ElementFilter,
    label: '已标注',
    count: counts.value.annotated + counts.value.incomplete,
  },
])

const selectedElement = computed(
  () => elements.value.find((element) => element.key === selectedKey.value) ?? null,
)
const selectedAssignment = computed(() =>
  selectedElement.value ? assignmentForKey(selectedElement.value.key) : null,
)
const selectedLabel = computed(() =>
  selectedElement.value ? labelOf(selectedElement.value.key) : '',
)
const selectedText = computed(() =>
  selectedElement.value && document.value
    ? document.value.fullText.slice(selectedElement.value.start, selectedElement.value.end)
    : '',
)
const pickerValue = computed<{ primaryTag: string; subType?: string }>(() => {
  const assignment = selectedAssignment.value
  const primaryTag = assignment?.primaryTag ?? ''
  return assignment?.subType ? { primaryTag, subType: assignment.subType } : { primaryTag }
})

const textSegments = computed<TextSegment[]>(() => {
  const doc = document.value
  if (!doc) return []
  const segments: TextSegment[] = []
  const rangeStart = Math.min(doc.reasoningStart, doc.reasoningEnd)
  const rangeEnd = Math.max(doc.reasoningStart, doc.reasoningEnd)
  let cursor = rangeStart
  let gapIndex = 0
  for (const element of elements.value) {
    const start = Math.max(element.start, rangeStart)
    if (start > cursor && cursor < rangeEnd) {
      segments.push({
        key: `gap-${gapIndex++}`,
        kind: 'gap',
        text: doc.fullText.slice(cursor, Math.min(start, rangeEnd)),
        element: null,
      })
    }
    segments.push({
      key: `element-${element.key}`,
      kind: 'element',
      text: doc.fullText.slice(element.start, element.end),
      element,
    })
    cursor = Math.max(cursor, element.end)
  }
  if (cursor < rangeEnd) {
    segments.push({
      key: `gap-${gapIndex++}`,
      kind: 'gap',
      text: doc.fullText.slice(cursor, rangeEnd),
      element: null,
    })
  }
  return segments
})

const filteredElements = computed(() => elements.value.filter((element) => matchesFilter(element.key)))

const saveStatusText = computed(() => {
  if (!isWritable.value) return '当前阶段只读'
  if (savingDraft.value || saveState.value === 'saving') return '正在保存草稿…'
  if (saveState.value === 'saved') return '草稿已保存，可稍后继续'
  if (saveState.value === 'error') return '草稿尚未保存，请查看提示后重试'
  return dirty.value ? '有未保存的修改，将在停止编辑约 5 秒后自动保存' : '尚未修改草稿'
})
const submitTitle = computed(() =>
  submitReady.value ? '提交当前要素标注' : (validationIssues.value[0]?.message ?? ''),
)

function assignmentForKey(key: string): ElementAssignmentInput | undefined {
  return assignments.value.find((assignment) => assignment.key === key)
}

function labelsOf(assignment: ElementAssignmentInput | undefined): {
  primaryTag: PrimaryTag | null
  subType: SubType | null
} {
  return { primaryTag: assignment?.primaryTag ?? null, subType: assignment?.subType ?? null }
}

function labelOf(key: string): string {
  const assignment = assignmentForKey(key)
  return elementTagLabel(assignment?.primaryTag ?? null, assignment?.subType ?? null)
}

function stateOf(key: string): 'unassigned' | 'incomplete' | 'annotated' {
  const assignment = assignmentForKey(key)
  if (!assignment?.primaryTag) return 'unassigned'
  return isElementComplete(assignment) ? 'annotated' : 'incomplete'
}

function stateTextOf(key: string): string {
  const state = stateOf(key)
  if (state === 'unassigned') return '待分配'
  if (state === 'annotated') return '已标注'
  return requiresSubType(assignmentForKey(key)?.primaryTag) ? '缺少子类型' : '标签不完整'
}

function matchesFilter(key: string): boolean {
  if (filterMode.value === 'all') return true
  const hasPrimary = Boolean(assignmentForKey(key)?.primaryTag)
  return filterMode.value === 'unassigned' ? !hasPrimary : hasPrimary
}

function elementText(element: StageElement): string {
  return document.value ? document.value.fullText.slice(element.start, element.end) : ''
}

function selectElement(key: string) {
  if (!elements.value.some((element) => element.key === key)) return
  selectedKey.value = key
}

function setFilter(next: ElementFilter) {
  filterMode.value = next
}

function snapshotAssignments(): ElementAssignmentInput[] {
  return assignments.value.map((assignment) => ({
    key: assignment.key,
    primaryTag: assignment.primaryTag ?? null,
    subType: assignment.subType ?? null,
  }))
}

function assignmentsEqual(
  left: ReadonlyArray<ElementAssignmentInput>,
  right: ReadonlyArray<ElementAssignmentInput>,
): boolean {
  if (left.length !== right.length) return false
  const rightByKey = new Map(right.map((assignment) => [assignment.key, assignment]))
  return left.every((assignment) => {
    const other = rightByKey.get(assignment.key)
    if (!other) return false
    return (
      (assignment.primaryTag ?? null) === (other.primaryTag ?? null) &&
      (assignment.subType ?? null) === (other.subType ?? null)
    )
  })
}

function initialAssignments(data: ElementMineResponse, ordered: StageElement[]): ElementAssignmentInput[] {
  const source: ReadonlyArray<ElementAssignmentInput> = isDraftNewerThanVersion(data)
    ? (data.draft?.elements ?? [])
    : data.currentVersion
      ? data.currentVersion.elements
      : ordered.map((element) => ({
          key: element.key,
          primaryTag: element.primaryTag ?? null,
          subType: element.subType ?? null,
        }))
  const byKey = new Map(source.map((assignment) => [assignment.key, assignment]))
  return ordered.map((element) => {
    const found = byKey.get(element.key)
    return {
      key: element.key,
      primaryTag: found?.primaryTag ?? null,
      subType: found?.subType ?? null,
    }
  })
}

/**
 * 提交成功后服务端可能仍保留更早的草稿；只有草稿晚于当前有效版本时，
 * 才代表提交后的新编辑，否则以当前有效版本为准。时间缺失时保守采用草稿。
 */
function isDraftNewerThanVersion(data: ElementMineResponse): boolean {
  if (!data.draft) return false
  if (!data.currentVersion) return true
  const draftAt = Date.parse(data.draft.updatedAt)
  const versionAt = Date.parse(data.currentVersion.submittedAt)
  if (Number.isNaN(draftAt) || Number.isNaN(versionAt)) return true
  return draftAt > versionAt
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

function pushHistory() {
  past.value = [...past.value.slice(-49), snapshotAssignments()]
  future.value = []
}

function applyAssignment(
  key: string,
  next: { primaryTag: PrimaryTag | null; subType: SubType | null },
) {
  const index = assignments.value.findIndex((assignment) => assignment.key === key)
  if (index < 0) return
  const current = assignments.value[index]
  if ((current.primaryTag ?? null) === next.primaryTag && (current.subType ?? null) === next.subType) {
    return
  }
  pushHistory()
  assignments.value = assignments.value.map((assignment, position) =>
    position === index
      ? { key, primaryTag: next.primaryTag, subType: next.subType }
      : { ...assignment },
  )
  markDirty()
}

function onPickerUpdate(value: { primaryTag: string; subType?: string }) {
  if (!isWritable.value || !selectedKey.value) return
  const current = selectedAssignment.value
  const primaryTag = value.primaryTag || null
  const samePrimary = primaryTag === (current?.primaryTag ?? null)
  const subType = value.subType ?? (samePrimary ? (current?.subType ?? null) : null)
  applyAssignment(selectedKey.value, labelsForSelection(primaryTag, subType))
}

function clearSelectedLabels() {
  if (!isWritable.value || !selectedKey.value) return
  applyAssignment(selectedKey.value, { primaryTag: null, subType: null })
}

function restoreSelection() {
  if (selectedKey.value && !elements.value.some((element) => element.key === selectedKey.value)) {
    selectedKey.value = null
  }
}

function undo() {
  if (!isWritable.value || !past.value.length) return
  const previous = past.value[past.value.length - 1]
  past.value = past.value.slice(0, -1)
  future.value = [...future.value, snapshotAssignments()].slice(-50)
  assignments.value = previous.map((assignment) => ({
    key: assignment.key,
    primaryTag: assignment.primaryTag ?? null,
    subType: assignment.subType ?? null,
  }))
  restoreSelection()
  markDirty()
}

function redo() {
  if (!isWritable.value || !future.value.length) return
  const next = future.value[future.value.length - 1]
  future.value = future.value.slice(0, -1)
  past.value = [...past.value.slice(-49), snapshotAssignments()]
  assignments.value = next.map((assignment) => ({
    key: assignment.key,
    primaryTag: assignment.primaryTag ?? null,
    subType: assignment.subType ?? null,
  }))
  restoreSelection()
  markDirty()
}

async function persistDraft(): Promise<boolean> {
  if (!isWritable.value || savingDraft.value) return false
  clearAutosave()
  const payload = buildElementDraftPayload(elements.value, assignments.value)
  savingDraft.value = true
  saveState.value = 'saving'
  saveError.value = ''
  try {
    const response = await saveElementDraft(
      props.taskId,
      props.docId,
      session.accessToken,
      payload,
    )
    if (mine.value) {
      mine.value = {
        ...mine.value,
        draft: {
          elements: payload.map((assignment) => ({
            key: assignment.key,
            primaryTag: assignment.primaryTag ?? null,
            subType: assignment.subType ?? null,
          })),
          updatedAt: response.updatedAt,
        },
      }
    }
    if (assignmentsEqual(assignments.value, payload)) {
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
  const issues = validateElementAssignments(assignments.value, elements.value, 'submit')
  if (issues.length) {
    submitError.value = issues[0].message
    return
  }
  submitting.value = true
  clearAutosave()
  const payload = buildElementSubmitPayload(elements.value, assignments.value)
  const requestId = pendingRequestId.value ?? newRequestId()
  pendingRequestId.value = requestId
  try {
    const response = await submitElement(
      props.taskId,
      props.docId,
      session.accessToken,
      requestId,
      payload,
    )
    if (mine.value) {
      mine.value = {
        ...mine.value,
        stageStatus: response.stageStatus,
        currentVersion: {
          id: response.versionId,
          submittedAt: response.submittedAt,
          elements: payload,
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
    if (error.code === 'STAGE_MISMATCH') return '当前文书尚未进入要素阶段，或统一版本尚未确认。'
    return error.message
  }
  return error instanceof Error ? error.message : '无法加载要素工作台，请稍后重试。'
}

function resetViewState() {
  past.value = []
  future.value = []
  selectedKey.value = null
  filterMode.value = 'all'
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
  assignments.value = []
  clearAutosave()
  resetViewState()
  try {
    const data = await getElementMine(props.taskId, props.docId, session.accessToken)
    if (sequence !== loadSequence) return
    const ordered = sortElementsBySeq(data.elements)
    mine.value = data
    assignments.value = initialAssignments(data, ordered)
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
  <section class="stage-page aw-page" aria-labelledby="element-title">
    <RouterLink class="stage-back" to="/my-tasks">← 返回我的任务</RouterLink>

    <PageState v-if="loadState === 'loading'" kind="loading" title="正在载入要素与标签…" />
    <PageState
      v-else-if="loadState === 'error'"
      kind="error"
      title="要素工作台加载失败"
      :description="loadError"
      @retry="loadMine"
    />

    <template v-else-if="mine && document">
      <header class="aw-head">
        <div>
          <p class="stage-eyebrow">ELEMENT WORKBENCH</p>
          <h1 id="element-title">{{ document.name }}</h1>
          <p class="aw-head-meta">
            <span>要素阶段</span>
            <span class="stage-badge" :class="stageBadgeClass">{{ stageStatusText }}</span>
            <span v-if="mine.currentVersion">
              当前有效版本：{{ formatDateTime(mine.currentVersion.submittedAt) }}
            </span>
            <span v-else>尚未提交有效版本</span>
          </p>
        </div>
        <p class="aw-head-note">
          要素的边界、数量与原文来自已确认的统一版本，本阶段只读；请为每个要素分配合法标签与子类型。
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
        data-testid="element-submit-error"
      >
        {{ submitError }}
      </p>

      <PageState
        v-if="!mine.elements.length"
        kind="empty"
        title="暂无可标注的要素"
        description="当前文书尚未形成已确认的统一要素版本，或要素阶段尚未开放。请返回“我的任务”查看当前状态。"
      />

      <div v-else class="aw-layout">
        <div class="aw-main">
          <div class="aw-toolbar" role="toolbar" aria-label="要素标注操作">
            <div class="aw-toolbar-group">
              <button
                type="button"
                class="aw-tool"
                data-testid="undo-element"
                :disabled="!isWritable || !canUndo"
                title="撤销上一步标签修改"
                @click="undo"
              >
                ↶ 撤销
              </button>
              <button
                type="button"
                class="aw-tool"
                data-testid="redo-element"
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
                data-testid="save-element-draft"
                :disabled="!isWritable || !dirty || savingDraft || submitting"
                @click="persistDraft"
              >
                {{ savingDraft ? '保存中…' : '保存草稿' }}
              </button>
              <button
                type="button"
                class="stage-button is-primary is-small"
                data-testid="submit-element"
                :disabled="!isWritable || submitting || savingDraft"
                :title="submitTitle"
                @click="submit"
              >
                {{ submitting ? '提交中…' : '提交要素结果' }}
              </button>
            </div>
          </div>
          <p class="aw-save-status" :class="`is-${saveState}`" role="status">{{ saveStatusText }}</p>
          <p
            v-if="saveError"
            class="stage-alert is-warning aw-inline-alert"
            role="alert"
            data-testid="element-save-error"
          >
            {{ saveError }}
          </p>

          <section class="aw-panel aw-text-panel" aria-labelledby="element-text-title">
            <div class="aw-panel-head">
              <div>
                <p class="stage-eyebrow">ORIGINAL TEXT</p>
                <h2 id="element-text-title">裁判理由原文</h2>
              </div>
              <span class="stage-hint">点击要素可选中并分配标签；要素边界在本阶段只读。</span>
            </div>
            <div class="aw-text" role="group" aria-label="裁判理由原文与要素">
              <template v-for="segment in textSegments" :key="segment.key">
                <span v-if="segment.kind === 'gap'" class="aw-gap">{{ segment.text }}</span>
                <button
                  v-else-if="segment.element"
                  type="button"
                  class="aw-seg"
                  :class="{
                    'is-selected': segment.element.key === selectedKey,
                    'is-dimmed': !matchesFilter(segment.element.key),
                    'is-highlighted': filterMode !== 'all' && matchesFilter(segment.element.key),
                    'is-unassigned': stateOf(segment.element.key) === 'unassigned',
                  }"
                  :aria-pressed="segment.element.key === selectedKey"
                  :data-element-segment="segment.element.key"
                  @click="selectElement(segment.element.key)"
                >
                  <span class="aw-seg-seq">P{{ segment.element.seq }}</span>{{ segment.text }}
                </button>
              </template>
            </div>
            <p class="aw-range-note">
              裁判理由范围：全文偏移 {{ document.reasoningStart }} – {{ document.reasoningEnd }}（共
              {{ document.reasoningEnd - document.reasoningStart }} 字符）
            </p>
          </section>

          <section class="aw-panel" aria-labelledby="element-list-title">
            <div class="aw-panel-head">
              <div>
                <p class="stage-eyebrow">ELEMENT LIST</p>
                <h2 id="element-list-title">要素列表（{{ elements.length }}）</h2>
              </div>
              <div class="aw-filter" role="group" aria-label="要素过滤">
                <button
                  v-for="option in filterOptions"
                  :key="option.value"
                  type="button"
                  class="aw-filter-button"
                  :class="{ 'is-active': filterMode === option.value }"
                  :aria-pressed="filterMode === option.value"
                  :data-filter="option.value"
                  @click="setFilter(option.value)"
                >
                  {{ option.label }}<span>{{ option.count }}</span>
                </button>
              </div>
            </div>
            <p v-if="!filteredElements.length" class="stage-hint">
              当前过滤条件下没有要素，可切换为“全部”查看。
            </p>
            <ol v-else class="aw-element-list">
              <li v-for="element in filteredElements" :key="element.key">
                <button
                  type="button"
                  class="aw-element-item"
                  :class="{ 'is-selected': element.key === selectedKey }"
                  :aria-pressed="element.key === selectedKey"
                  :data-element-key="element.key"
                  @click="selectElement(element.key)"
                >
                  <span class="aw-element-seq">P{{ element.seq }}</span>
                  <span class="aw-element-range">{{ element.start }} – {{ element.end }}</span>
                  <span class="aw-element-text" :title="elementText(element)">
                    {{ elementText(element) }}
                  </span>
                  <span class="aw-element-meta">
                    <span class="aw-element-label">{{ labelOf(element.key) }}</span>
                    <span class="aw-state" :class="`is-${stateOf(element.key)}`">
                      {{ stateTextOf(element.key) }}
                    </span>
                  </span>
                </button>
              </li>
            </ol>
          </section>
        </div>

        <aside class="aw-rail" aria-label="标签分配与校验">
          <section class="aw-panel aw-tag-panel" aria-labelledby="element-tag-title">
            <div class="aw-panel-head">
              <div>
                <p class="stage-eyebrow">LABELS</p>
                <h2 id="element-tag-title">
                  {{ selectedElement ? `标签分配 · P${selectedElement.seq}` : '标签分配' }}
                </h2>
              </div>
            </div>
            <template v-if="selectedElement">
              <p class="aw-selected-label">
                <span class="stage-hint">当前标签</span>
                <strong>{{ selectedLabel }}</strong>
              </p>
              <p class="aw-selected-text">{{ selectedText }}</p>
              <fieldset
                class="aw-picker-fieldset"
                :disabled="!isWritable"
                :aria-disabled="isWritable ? undefined : 'true'"
                data-testid="element-tag-picker"
              >
                <TeachingTagPicker :model-value="pickerValue" @update:model-value="onPickerUpdate" />
              </fieldset>
              <div class="aw-tag-actions">
                <button
                  type="button"
                  class="stage-button is-secondary is-small"
                  data-testid="clear-element-tag"
                  :disabled="!isWritable || !selectedAssignment?.primaryTag"
                  @click="clearSelectedLabels"
                >
                  清空标签
                </button>
                <span class="stage-hint">
                  {{
                    isWritable
                      ? '修改一级标签时，不再适用的二级子类型会被清空。'
                      : '当前阶段只读，标签选择已禁用。'
                  }}
                </span>
              </div>
            </template>
            <p v-else class="stage-hint">
              先在原文或要素列表中点选一个要素，再为它选择一级标签；GM、SM 还必须选择对应的二级子类型。
            </p>
          </section>

          <section
            class="aw-panel aw-validation"
            :class="submitReady ? 'is-valid' : 'is-invalid'"
            aria-labelledby="element-check-title"
          >
            <p class="stage-eyebrow">LABEL CHECK</p>
            <h2 id="element-check-title">标签标注进度</h2>
            <dl class="aw-stats">
              <div>
                <dt>已标注</dt>
                <dd data-testid="count-annotated">{{ counts.annotated }}</dd>
              </div>
              <div>
                <dt>缺少子类型</dt>
                <dd data-testid="count-incomplete">{{ counts.incomplete }}</dd>
              </div>
              <div>
                <dt>待分配</dt>
                <dd data-testid="count-unassigned">{{ counts.unassigned }}</dd>
              </div>
            </dl>
            <p class="aw-check-state" role="status">
              {{
                submitReady
                  ? '标签完整，可提交'
                  : `尚有 ${validationIssues.length} 项需要补全，暂不可提交`
              }}
            </p>
            <ul v-if="validationIssues.length" class="aw-issues" aria-label="待补全项">
              <li v-for="(issue, index) in validationIssues" :key="index">{{ issue.message }}</li>
            </ul>
            <p v-else class="stage-hint">
              每个要素都已有一级标签；需要子类型的要素也已选择二级子类型。
            </p>
          </section>
        </aside>
      </div>
    </template>
  </section>
</template>

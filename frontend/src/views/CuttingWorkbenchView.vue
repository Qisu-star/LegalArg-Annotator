<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, RouterLink } from 'vue-router'
import CuttingCanvas from '@/components/CuttingCanvas.vue'
import PageState from '@/components/PageState.vue'
import { ApiRequestError } from '@/api/errors'
import {
  getCuttingMine,
  saveCuttingDraft,
  submitCutting,
  type AnnotationMineResponse,
} from '@/api/annotations'
import { useSessionStore } from '@/stores/session'
import {
  cloneUnits,
  deriveCandidateBoundaries,
  mergeUnitWithNext,
  precutUnits,
  semanticHints,
  sortUnits,
  splitUnitAt,
  unitKey,
  validateCuttingUnits,
  type CuttingUnitRange,
} from '@/domain/cutting'

const props = defineProps<{ taskId: string; docId: string }>()
const session = useSessionStore()

const mine = ref<AnnotationMineResponse | null>(null)
const loadState = ref<'loading' | 'ready' | 'error'>('loading')
const loadError = ref('')
const units = ref<CuttingUnitRange[]>([])
const selected = ref<CuttingUnitRange | null>(null)
const past = ref<CuttingUnitRange[][]>([])
const future = ref<CuttingUnitRange[][]>([])
const dirty = ref(false)
const savingDraft = ref(false)
const saveState = ref<'idle' | 'saving' | 'saved' | 'error' | 'local'>('idle')
const saveError = ref('')
const saveNotice = ref('')
const submitError = ref('')
const submitNotice = ref('')
const submitting = ref(false)
const pendingRequestId = ref<string | null>(null)
const recovery = ref<{ units: CuttingUnitRange[]; savedAt: string } | null>(null)
const startedFromEmpty = ref(false)
let autosaveTimer: ReturnType<typeof setTimeout> | null = null
let loadSequence = 0

const localKey = computed(
  () => `legalarg:cutting-draft:${session.user?.id ?? 'anonymous'}:${props.taskId}:${props.docId}`,
)
const document = computed(() => mine.value?.document ?? null)
const reasoningText = computed(() => {
  if (!document.value) return ''
  return document.value.fullText.slice(document.value.reasoningStart, document.value.reasoningEnd)
})
const candidateBoundaries = computed(() =>
  document.value
    ? deriveCandidateBoundaries(reasoningText.value, document.value.reasoningStart)
    : [],
)
const selectedKey = computed(() => (selected.value ? unitKey(selected.value) : null))
const isWritable = computed(() => Boolean(mine.value?.writable) && !mine.value?.locked)
const isLocked = computed(() => Boolean(mine.value?.locked))
const validation = computed(() =>
  document.value
    ? validateCuttingUnits(units.value, document.value.reasoningStart, document.value.reasoningEnd)
    : { valid: false, message: '', issue: null },
)
const hints = computed(() =>
  document.value ? semanticHints(units.value, reasoningText.value, document.value.reasoningStart) : [],
)
const canUndo = computed(() => past.value.length > 0)
const canRedo = computed(() => future.value.length > 0)
const selectedIndex = computed(() => {
  if (!selected.value) return -1
  return units.value.findIndex(
    (unit) => unit.start === selected.value?.start && unit.end === selected.value?.end,
  )
})
const canMergeNext = computed(
  () => selectedIndex.value >= 0 && selectedIndex.value < units.value.length - 1 && isWritable.value,
)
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
const saveStatusText = computed(() => {
  if (!isWritable.value) return '当前阶段只读'
  if (savingDraft.value || saveState.value === 'saving') return '正在保存草稿…'
  if (saveState.value === 'saved') return '草稿已自动保存，可稍后继续'
  if (saveState.value === 'error' || saveState.value === 'local') return '草稿已暂存在本地浏览器，尚未同步到服务端'
  return dirty.value ? '有未保存的修改，将在停止编辑约 5 秒后自动保存' : '尚未修改草稿'
})

function snapshot(): CuttingUnitRange[] {
  return cloneUnits(units.value)
}

function sameUnits(left: ReadonlyArray<CuttingUnitRange>, right: ReadonlyArray<CuttingUnitRange>): boolean {
  return (
    left.length === right.length &&
    left.every((unit, index) => unit.start === right[index].start && unit.end === right[index].end)
  )
}

/**
 * 提交成功后服务端可能仍保留更早的草稿；只有草稿晚于当前有效版本时，
 * 才代表提交后的新编辑，否则以当前有效版本为准，避免重新进入时看到旧结果。
 */
function isDraftNewerThanVersion(data: AnnotationMineResponse): boolean {
  if (!data.draft) return false
  if (!data.currentVersion) return true
  const draftAt = Date.parse(data.draft.updatedAt)
  const versionAt = Date.parse(data.currentVersion.submittedAt)
  if (Number.isNaN(draftAt) || Number.isNaN(versionAt)) return true
  return draftAt > versionAt
}

function readLocalFallback(): { units: CuttingUnitRange[]; savedAt: string } | null {
  try {
    const raw = localStorage.getItem(localKey.value)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { units?: unknown; savedAt?: unknown }
    if (!Array.isArray(parsed.units)) return null
    const cleaned = parsed.units.filter(
      (unit): unit is CuttingUnitRange =>
        Boolean(unit) &&
        typeof unit === 'object' &&
        Number.isInteger((unit as CuttingUnitRange).start) &&
        Number.isInteger((unit as CuttingUnitRange).end),
    )
    if (!cleaned.length) return null
    return {
      units: sortUnits(cloneUnits(cleaned)),
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    }
  } catch {
    return null
  }
}

function writeLocalFallback() {
  try {
    localStorage.setItem(
      localKey.value,
      JSON.stringify({ units: snapshot(), savedAt: new Date().toISOString() }),
    )
  } catch {
    // 浏览器禁用本地存储时仍保留页面状态；服务端保存失败会显示错误。
  }
}

function removeLocalFallback() {
  try {
    localStorage.removeItem(localKey.value)
  } catch {
    // ignore
  }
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
  }, 5000)
}

function markDirty() {
  if (!isWritable.value) return
  dirty.value = true
  startedFromEmpty.value = false
  pendingRequestId.value = null
  submitNotice.value = ''
  scheduleAutosave()
}

function pushHistory() {
  past.value = [...past.value.slice(-49), snapshot()]
  future.value = []
}

function applyUnits(next: CuttingUnitRange[], keepSelection = false) {
  const previous = selected.value
  units.value = sortUnits(next)
  if (!keepSelection || !previous || !units.value.some((unit) => unitKey(unit) === unitKey(previous))) {
    selected.value = null
  }
  markDirty()
}

function selectUnit(unit: CuttingUnitRange) {
  if (!isWritable.value) return
  selected.value = { start: unit.start, end: unit.end }
}

function undo() {
  if (!isWritable.value || !past.value.length) return
  const previous = past.value[past.value.length - 1]
  past.value = past.value.slice(0, -1)
  future.value = [snapshot(), ...future.value]
  units.value = sortUnits(cloneUnits(previous))
  selected.value = null
  markDirty()
}

function redo() {
  if (!isWritable.value || !future.value.length) return
  const next = future.value[0]
  future.value = future.value.slice(1)
  past.value = [...past.value, snapshot()]
  units.value = sortUnits(cloneUnits(next))
  selected.value = null
  markDirty()
}

function mergeNext() {
  if (!isWritable.value || selectedIndex.value < 0 || selectedIndex.value >= units.value.length - 1) return
  const merged = mergeUnitWithNext(units.value, selectedIndex.value)
  pushHistory()
  applyUnits(merged)
}

function splitAt(position: number) {
  if (!isWritable.value || !candidateBoundaries.value.some((boundary) => boundary.position === position)) return
  pushHistory()
  applyUnits(splitUnitAt(units.value, position))
}

function resetPrecut() {
  if (!isWritable.value || !document.value) return
  pushHistory()
  selected.value = null
  applyUnits(precutUnits(reasoningText.value, document.value.reasoningStart))
  saveNotice.value = '已按一级边界重置为预切单元。'
}

function clearAll() {
  if (!isWritable.value) return
  pushHistory()
  selected.value = null
  applyUnits([])
}

function recoverLocal() {
  if (!recovery.value || !isWritable.value) return
  pushHistory()
  const local = recovery.value
  recovery.value = null
  applyUnits(cloneUnits(local.units))
  saveState.value = 'local'
  saveNotice.value = '已恢复本地暂存的草稿，尚未同步到服务端。'
}

function discardLocal() {
  removeLocalFallback()
  recovery.value = null
}

async function persistDraft(): Promise<boolean> {
  if (!isWritable.value || savingDraft.value) return false
  clearAutosave()
  const payload = snapshot()
  savingDraft.value = true
  saveState.value = 'saving'
  saveError.value = ''
  try {
    await saveCuttingDraft(props.taskId, props.docId, session.accessToken, payload)
    if (sameUnits(units.value, payload)) {
      dirty.value = false
      removeLocalFallback()
      saveState.value = 'saved'
    } else {
      saveState.value = 'idle'
      scheduleAutosave()
    }
    saveNotice.value = ''
    return true
  } catch (error) {
    saveState.value = 'error'
    saveError.value = error instanceof Error ? error.message : '草稿保存失败，请稍后重试'
    writeLocalFallback()
    if (error instanceof ApiRequestError && error.code === 'STAGE_LOCKED' && mine.value) {
      mine.value = { ...mine.value, locked: true, writable: false }
    }
    return false
  } finally {
    savingDraft.value = false
  }
}

function handleEditorBlur(event: FocusEvent) {
  const current = event.currentTarget as HTMLElement | null
  const next = event.relatedTarget as Node | null
  if (next && current?.contains(next)) return
  if (dirty.value && isWritable.value) void persistDraft()
}

function handleBeforeUnload(event: BeforeUnloadEvent) {
  if (!dirty.value || !isWritable.value) return
  writeLocalFallback()
  event.preventDefault()
  event.returnValue = ''
}

function newRequestId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  } catch {
    // fall through
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

async function submit() {
  if (!isWritable.value || submitting.value) return
  if (!validation.value.valid) {
    submitError.value = validation.value.message
    return
  }
  submitting.value = true
  submitError.value = ''
  submitNotice.value = ''
  clearAutosave()
  const payload = snapshot()
  const requestId = pendingRequestId.value ?? newRequestId()
  pendingRequestId.value = requestId
  try {
    const response = await submitCutting(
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
          units: payload.map((unit, index) => ({ ...unit, seq: index + 1 })),
        },
      }
    }
    past.value = []
    future.value = []
    selected.value = null
    dirty.value = false
    startedFromEmpty.value = false
    pendingRequestId.value = null
    saveState.value = 'saved'
    saveError.value = ''
    saveNotice.value = ''
    removeLocalFallback()
    submitNotice.value = `提交成功：已生成新版本，当前状态为“${stageStatusText.value || response.stageStatus}”。`
  } catch (error) {
    if (error instanceof ApiRequestError) {
      if (error.code === 'STAGE_LOCKED') {
        if (mine.value) mine.value = { ...mine.value, locked: true, writable: false }
        submitError.value = '当前阶段已进入裁定并锁定，标注内容只读。'
      } else if (error.code === 'STAGE_MISMATCH') {
        submitError.value = '当前阶段已变化，请返回我的任务后重新进入。'
      } else {
        submitError.value = error.message
      }
    } else {
      submitError.value = error instanceof Error ? error.message : '提交失败，请稍后重试。'
    }
    if (isWritable.value) {
      writeLocalFallback()
      saveState.value = 'local'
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
    if (error.code === 'STAGE_MISMATCH') return '当前文书尚未轮到切割阶段，或该阶段已结束。'
    return error.message
  }
  return error instanceof Error ? error.message : '无法加载切割工作台，请稍后重试。'
}

async function loadMine() {
  const sequence = ++loadSequence
  loadState.value = 'loading'
  loadError.value = ''
  clearAutosave()
  try {
    const data = await getCuttingMine(props.taskId, props.docId, session.accessToken)
    if (sequence !== loadSequence) return
    mine.value = data
    past.value = []
    future.value = []
    selected.value = null
    dirty.value = false
    savingDraft.value = false
    submitting.value = false
    pendingRequestId.value = null
    saveError.value = ''
    saveNotice.value = ''
    submitError.value = ''
    submitNotice.value = ''
    saveState.value = 'idle'
    recovery.value = null
    startedFromEmpty.value = !data.draft && !data.currentVersion
    const reasoning = data.document.fullText.slice(data.document.reasoningStart, data.document.reasoningEnd)
    const sourceUnits = isDraftNewerThanVersion(data)
      ? data.draft!.units
      : data.currentVersion?.units ?? precutUnits(reasoning, data.document.reasoningStart)
    units.value = sortUnits(cloneUnits(sourceUnits))
    const local = readLocalFallback()
    if (local && !sameUnits(local.units, units.value)) {
      recovery.value = local
    } else if (local) {
      removeLocalFallback()
    }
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
  window.addEventListener('beforeunload', handleBeforeUnload)
  void loadMine()
})

onBeforeUnmount(() => {
  clearAutosave()
  window.removeEventListener('beforeunload', handleBeforeUnload)
})

onBeforeRouteLeave(async () => {
  clearAutosave()
  if (!dirty.value || !isWritable.value) return true
  const saved = await persistDraft()
  if (saved) return true
  writeLocalFallback()
  return window.confirm('草稿保存失败，已暂存在本地浏览器；仍要离开当前标注页吗？')
})

function unitText(unit: CuttingUnitRange): string {
  const start = document.value?.reasoningStart ?? 0
  const text = reasoningText.value.slice(unit.start - start, unit.end - start)
  return text.length > 48 ? `${text.slice(0, 48)}…` : text
}

function formatDateTime(value: string): string {
  return value.replace('T', ' ').slice(0, 16)
}
</script>

<template>
  <section class="stage-page cutting-page" aria-labelledby="cutting-title">
    <RouterLink class="stage-back" to="/my-tasks">← 返回我的任务</RouterLink>

    <PageState v-if="loadState === 'loading'" kind="loading" title="正在载入文书与切割单元…" />
    <PageState
      v-else-if="loadState === 'error'"
      kind="error"
      title="切割工作台加载失败"
      :description="loadError"
      @retry="loadMine"
    />

    <template v-else-if="mine && document">
      <header class="cut-head">
        <div>
          <p class="stage-eyebrow">CUTTING WORKBENCH</p>
          <h1 id="cutting-title">{{ document.name }}</h1>
          <p class="cut-head-meta">
            <span>切割阶段</span>
            <span class="stage-badge" :class="isLocked ? 'is-neutral' : mine.stageStatus === 'pending_adjudication' ? 'is-success' : 'is-progress'">{{ stageStatusText }}</span>
            <span v-if="mine.currentVersion">当前有效版本：{{ formatDateTime(mine.currentVersion.submittedAt) }}</span>
            <span v-else>尚未提交有效版本</span>
          </p>
        </div>
        <p class="cut-head-note">仅显示裁判理由范围。合并、拆分与恢复草稿都不会丢失原文。</p>
      </header>

      <p v-if="isLocked" class="stage-alert is-warning cut-banner" role="status">
        当前阶段正在裁定，标注已锁定；页面只读，保存和提交已禁用。
      </p>
      <p v-else-if="!mine.writable" class="stage-alert is-warning cut-banner" role="status">
        当前阶段不可写，页面只读。请返回“我的任务”查看当前状态。
      </p>
      <p v-if="submitNotice" class="stage-alert is-success cut-banner" role="status">{{ submitNotice }}</p>
      <p v-if="submitError" class="stage-alert is-error cut-banner" role="alert">{{ submitError }}</p>

      <section v-if="recovery" class="cut-recovery" role="status" aria-labelledby="cut-recovery-title">
        <div>
          <p class="stage-eyebrow">LOCAL RECOVERY</p>
          <h2 id="cut-recovery-title">检测到未同步的本地草稿</h2>
          <p>本机暂存于 {{ recovery.savedAt ? formatDateTime(recovery.savedAt) : '此前一次编辑' }}，包含 {{ recovery.units.length }} 个单元；请选择恢复或放弃。恢复不会覆盖已提交版本，直到你主动提交。</p>
        </div>
        <div class="cut-recovery-actions">
          <button type="button" class="stage-button is-primary" :disabled="!isWritable" @click="recoverLocal">恢复本地草稿</button>
          <button type="button" class="stage-button is-secondary" @click="discardLocal">放弃本地草稿</button>
        </div>
      </section>

      <div class="cut-layout">
        <aside class="cut-rail cut-rail-left" aria-label="工作台导航与规则">
          <nav aria-label="标注阶段">
            <ol class="cut-stage-list">
              <li class="is-active" aria-current="step"><span>01</span><strong>切割</strong><small>当前阶段</small></li>
              <li><span>02</span><strong>要素</strong><small>后续阶段</small></li>
              <li><span>03</span><strong>关系</strong><small>后续阶段</small></li>
            </ol>
          </nav>
          <section class="cut-legend" aria-labelledby="cut-legend-title">
            <h2 id="cut-legend-title">候选边界</h2>
            <p><span class="cut-legend-mark is-primary" aria-hidden="true"></span>一级：句号、分号</p>
            <p><span class="cut-legend-mark is-secondary" aria-hidden="true"></span>二级考查点：逗号</p>
            <p class="stage-hint">顿号不切分；双引号内部不生成候选边界。点击已形成单元内部的候选边界可拆分。</p>
          </section>
          <section class="cut-rail-tip">
            <h2>当前入口</h2>
            <p>只显示切割单元、边界与原文覆盖。要素标签、关系和图示将在后续阶段出现。</p>
            <p class="stage-hint">提交前会同时进行浏览器侧校验与服务端权威校验；语义提示不会阻断提交。</p>
          </section>
        </aside>

        <div class="cut-main">
          <div class="cut-toolbar" role="toolbar" aria-label="切割编辑操作">
            <div class="cut-toolbar-group">
              <button type="button" class="cut-tool" :disabled="!canUndo || !isWritable" title="撤销上一步" @click="undo">↶ 撤销</button>
              <button type="button" class="cut-tool" :disabled="!canRedo || !isWritable" title="重做" @click="redo">↷ 重做</button>
              <button type="button" class="cut-tool" :disabled="!canMergeNext" title="把选中的单元与下一单元合并" @click="mergeNext">合并下一单元</button>
              <button type="button" class="cut-tool" :disabled="!isWritable" title="清空全部单元，重新开始" @click="clearAll">清空</button>
              <button type="button" class="cut-tool" :disabled="!isWritable" title="按一级边界重新生成预切单元" @click="resetPrecut">重置为预切</button>
            </div>
            <div class="cut-toolbar-group cut-toolbar-actions">
              <button type="button" class="stage-button is-secondary is-small" :disabled="!isWritable || !dirty || savingDraft || submitting" @click="persistDraft">
                {{ savingDraft ? '保存中…' : '保存草稿' }}
              </button>
              <button
                type="button"
                class="stage-button is-primary is-small"
                :disabled="!isWritable || !validation.valid || submitting || savingDraft"
                :title="!validation.valid ? validation.message : '提交当前切割结果'"
                data-testid="submit-cutting"
                @click="submit"
              >
                {{ submitting ? '提交中…' : '提交切割结果' }}
              </button>
            </div>
          </div>

          <p class="cut-save-status" :class="`is-${saveState}`" role="status">{{ saveStatusText }}</p>
          <p v-if="saveError" class="stage-alert is-warning cut-save-error" role="alert">{{ saveError }}</p>
          <p v-if="startedFromEmpty && !dirty" class="stage-alert is-success cut-banner">
            首次进入：已按一级边界生成预切单元，你可以合并或拆分后保存草稿、提交。
          </p>

          <div v-if="!units.length" class="cut-empty" role="status">
            <strong>当前没有切割单元</strong>
            <p>可以从预切边界重新开始，恢复本地草稿，或撤销上一步。</p>
            <button type="button" class="stage-button is-secondary is-small" :disabled="!isWritable" @click="resetPrecut">从预切边界开始</button>
          </div>
          <div class="cut-editor" @focusout="handleEditorBlur">
            <CuttingCanvas
              :text="reasoningText"
              :base-offset="document.reasoningStart"
              :units="units"
              :boundaries="candidateBoundaries"
              :selected-key="selectedKey"
              :disabled="!isWritable"
              :issue="validation.issue"
              @select="selectUnit"
              @split="splitAt"
            />
          </div>
          <p class="cut-range-note">裁判理由范围：全文偏移 {{ document.reasoningStart }} – {{ document.reasoningEnd }}（共 {{ reasoningText.length }} 字符）</p>

          <div class="cut-unit-section" aria-labelledby="cut-unit-title">
            <div class="cut-unit-head">
              <h2 id="cut-unit-title">当前单元列表</h2>
              <span>{{ units.length }} 个单元 · 点击选中后可在工具栏合并下一单元</span>
            </div>
            <ol v-if="units.length" class="cut-unit-list">
              <li v-for="(unit, index) in units" :key="unitKey(unit)">
                <button
                  type="button"
                  class="cut-unit-item"
                  :class="{ 'is-selected': unitKey(unit) === selectedKey }"
                  :disabled="!isWritable"
                  :aria-pressed="unitKey(unit) === selectedKey"
                  :data-unit-select="unitKey(unit)"
                  @click="selectUnit(unit)"
                >
                  <span class="cut-unit-number">单元 {{ index + 1 }}</span>
                  <span class="cut-unit-offset">{{ unit.start }} – {{ unit.end }}</span>
                  <span class="cut-unit-text">{{ unitText(unit) }}</span>
                </button>
              </li>
            </ol>
            <p v-else class="stage-hint">暂无切割单元。</p>
          </div>
        </div>

        <aside class="cut-rail cut-rail-right" aria-label="切割校验与进度">
          <section class="cut-check-card" :class="validation.valid ? 'is-valid' : 'is-invalid'" aria-labelledby="cut-check-title">
            <p class="stage-eyebrow">VALIDATION</p>
            <h2 id="cut-check-title">完整性校验</h2>
            <p class="cut-check-state">{{ validation.valid ? '无损覆盖，可提交' : '需要修正，暂不可提交' }}</p>
            <p class="cut-check-message" role="status">{{ validation.message }}</p>
            <dl class="cut-stats">
              <div><dt>单元数</dt><dd>{{ units.length }}</dd></div>
              <div><dt>覆盖率</dt><dd>{{ validation.valid ? '100%' : '未完成' }}</dd></div>
            </dl>
          </section>

          <section v-if="selected" class="cut-selected-card" aria-labelledby="cut-selected-title">
            <p class="stage-eyebrow">SELECTION</p>
            <h2 id="cut-selected-title">已选单元 {{ selectedIndex + 1 }}</h2>
            <p class="stage-mono">{{ selected.start }} – {{ selected.end }} · {{ selected.end - selected.start }} 字符</p>
            <p class="cut-selected-text">{{ unitText(selected) }}</p>
            <p class="stage-hint">工具栏可合并下一单元；点击本单元内部的候选边界可拆分。</p>
          </section>

          <section v-if="hints.length" class="cut-hints" aria-labelledby="cut-hints-title">
            <p class="stage-eyebrow">SOFT HINTS</p>
            <h2 id="cut-hints-title">语义提示</h2>
            <ul>
              <li v-for="hint in hints" :key="hint">{{ hint }}</li>
            </ul>
            <p class="stage-hint">这些提示不会阻断提交；服务端无损校验通过后即可提交。</p>
          </section>
        </aside>
      </div>
    </template>
  </section>
</template>

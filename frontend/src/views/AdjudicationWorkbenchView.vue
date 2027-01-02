<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AdjudicationComparePanel from '@/components/AdjudicationComparePanel.vue'
import ArgumentDiagram from '@/components/ArgumentDiagram.vue'
import PageState from '@/components/PageState.vue'
import { ApiRequestError } from '@/api/errors'
import {
  cancelAdjudication,
  confirmAdjudication,
  getAdjudication,
  getPendingAdjudication,
  listAdjudicationComments,
  rejectAdjudication,
  saveAdjudicationDraft,
  startAdjudication,
  transferAdjudication,
  type AdjudicationComment,
  type AdjudicationCommentRequest,
  type AdjudicationDetail,
  type AdjudicationPending,
  type AdjudicationStage,
} from '@/api/adjudications'
import {
  adoptSubmission,
  allSubmissionsConsistent,
  applyCuttingMerge,
  applyCuttingSplit,
  applyElementLabels,
  applyRelationAdd,
  applyRelationDelete,
  buildDraftPayload,
  consistencyRateText,
  cuttingBoundaryCurrentInclude,
  cuttingThresholdBlocked,
  elementCurrentOptionIndex,
  elementUniverseFromDetail,
  elementUniverseFromPending,
  excludeRelationExpression,
  findSubmission,
  includeRelationFromSubmission,
  relationDiffCurrentInclude,
  resetRelationDiff,
  selectCuttingBoundary,
  selectElementOption,
  stageLabel,
  stageShortHint,
  stateFromDetail,
  validateAdjudicationState,
  type AdjudicationElementDiff,
  type AdjudicationRelationDiff,
  type AdjudicationState,
} from '@/domain/adjudication'
import {
  NON_PROPOSITION_TAGS,
  PROPOSITION_TAGS,
  RELATION_TYPES,
  allowedSubTypes,
  elementTagLabel,
  nextRelationKey,
  normalizedRelationExpressions,
  relationDependents,
  relationDisplayList,
  relationExpressions,
  relationRuleHint,
  sortElementsBySeq,
  subTypeName,
  validateRelations,
  type AnnotationRelation,
  type RelationKind,
  type RelationOperand,
} from '@/domain/annotation'
import type { DiagramLayout } from '@/domain/diagram'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{ taskId: string; stage: string; docId: string }>()
const session = useSessionStore()

type BusyAction = '' | 'start' | 'save' | 'confirm' | 'reject' | 'cancel' | 'transfer'

const stage = computed<AdjudicationStage>(() =>
  props.stage === 'element' || props.stage === 'relation' ? props.stage : 'cutting',
)
const token = computed(() => session.accessToken)

const pending = ref<AdjudicationPending | null>(null)
const detail = ref<AdjudicationDetail | null>(null)
const draftState = ref<AdjudicationState | null>(null)
const loadState = ref<'loading' | 'ready' | 'error'>('loading')
const loadError = ref('')
const notice = ref('')
const actionError = ref('')
const editError = ref('')
const busyAction = ref<BusyAction>('')
const dirty = ref(false)
const comments = ref<AdjudicationComment[]>([])
let loadSequence = 0

const submissions = computed(() => detail.value?.submissions ?? pending.value?.submissions ?? [])
const document = computed(() => detail.value?.document ?? pending.value?.document ?? null)
const universe = computed(() => {
  if (detail.value) {
    return elementUniverseFromDetail(
      detail.value,
      pending.value ? elementUniverseFromPending(pending.value) : [],
    )
  }
  return pending.value ? elementUniverseFromPending(pending.value) : []
})
const unifiedElements = computed(() => {
  const preview = detail.value?.preview?.elements ?? []
  if (preview.length) {
    return sortElementsBySeq(preview).map((element) => ({
      key: element.key,
      seq: element.seq,
      start: element.start,
      end: element.end,
    }))
  }
  const pendingElements = pending.value?.elements ?? []
  if (pendingElements.length) {
    return sortElementsBySeq(pendingElements).map((element) => ({
      key: element.key,
      seq: element.seq,
      start: element.start,
      end: element.end,
    }))
  }
  return universe.value
})
const baseVersionId = computed(() => detail.value?.baseVersionId ?? pending.value?.defaultBaseVersionId ?? null)
const baseSubmission = computed(
  () => findSubmission(submissions.value, baseVersionId.value) ?? submissions.value[0] ?? null,
)
const consistency = computed(() => detail.value?.consistency ?? pending.value?.consistency ?? null)
const currentUserId = computed(() => session.user?.id ?? '')
const isDraft = computed(
  () => detail.value?.status === 'draft' && detail.value?.stageStatus === 'adjudicating',
)
const transferredExpertId = computed(() => detail.value?.transferredExpertId ?? null)
const canWrite = computed(() => {
  if (!detail.value || !isDraft.value) return false
  if (transferredExpertId.value) return transferredExpertId.value === currentUserId.value
  return detail.value.adjudicatorId === currentUserId.value
})
const isExpertView = computed(
  () => Boolean(transferredExpertId.value) && transferredExpertId.value === currentUserId.value,
)
const canTransfer = computed(
  () =>
    canWrite.value &&
    !isExpertView.value &&
    !transferredExpertId.value &&
    (detail.value?.experts?.length ?? 0) > 0,
)
const thresholdBlocked = computed(
  () => Boolean(consistency.value) && stage.value === 'cutting' && cuttingThresholdBlocked(stage.value, consistency.value!),
)
const allConsistent = computed(() => (consistency.value ? allSubmissionsConsistent(consistency.value) : false))
const validation = computed(() => {
  if (!detail.value || !draftState.value || !document.value) {
    return { valid: false, issues: ['尚未加载裁定内容'] }
  }
  return validateAdjudicationState(stage.value, draftState.value, {
    document: document.value,
    universe: universe.value,
  })
})
const confirmBlockedReason = computed(() => {
  if (!detail.value) return ''
  if (!canWrite.value) return '当前账号对该裁定只有查看权限，不能确认。'
  if (detail.value.status !== 'draft') return '本次裁定已结束，不能再次确认。'
  if (thresholdBlocked.value) {
    return '切割阶段参与比较的最低两两一致率必须严格超过 80%，当前未达标，不能确认，只能打回或继续修改。'
  }
  if (!validation.value.valid) return validation.value.issues[0] ?? '拼装结果校验未通过。'
  return ''
})
const statusLabel = computed(() => {
  const status = detail.value?.status
  if (status === 'draft') return '裁定中'
  if (status === 'confirmed') return '已确认'
  if (status === 'rejected') return '已打回'
  if (status === 'cancelled') return '已取消'
  return ''
})
const stageStatusLabel = computed(() => {
  const status = detail.value?.stageStatus
  if (status === 'annotating') return '阶段：标注中'
  if (status === 'pending_adjudication') return '阶段：待裁定'
  if (status === 'adjudicating') return '阶段：裁定中'
  if (status === 'completed') return '阶段：已完成'
  return ''
})

const currentCuttingDiffs = computed(
  () => detail.value?.cuttingBoundaryDiffs ?? pending.value?.cuttingBoundaryDiffs ?? [],
)
const currentElementDiffs = computed(
  () => detail.value?.elementDiffs ?? pending.value?.elementDiffs ?? [],
)
const currentRelationDiffs = computed(
  () => detail.value?.relationDiffs ?? pending.value?.relationDiffs ?? [],
)
const compareBaseId = computed(
  () => detail.value?.baseVersionId ?? pending.value?.defaultBaseVersionId ?? null,
)

const cuttingUnitRows = computed(() => {
  if (!draftState.value) return []
  return draftState.value.units.map((unit, index) => ({
    ...unit,
    index,
    text: excerpt(unit.start, unit.end),
  }))
})

interface ElementRow {
  key: string
  seq: number
  text: string
  primaryTag: string | null
  subType: string | null
  label: string
  complete: boolean
}

const elementRows = computed<ElementRow[]>(() => {
  if (!draftState.value) return []
  const byKey = new Map((detail.value?.preview?.elements ?? []).map((element) => [element.key, element]))
  const pendingByKey = new Map((pending.value?.elements ?? []).map((element) => [element.key, element]))
  return universe.value.map(({ key, seq }) => {
    const assignment = draftState.value!.elements.find((element) => element.key === key)
    const source = byKey.get(key) ?? pendingByKey.get(key)
    const text =
      source && typeof source.start === 'number' && typeof source.end === 'number'
        ? excerpt(source.start, source.end, 60)
        : ''
    const primaryTag = assignment?.primaryTag ?? null
    const subType = assignment?.subType ?? null
    return {
      key,
      seq,
      text,
      primaryTag,
      subType,
      label: elementTagLabel(primaryTag, subType),
      complete:
        Boolean(primaryTag) &&
        (allowedSubTypes(primaryTag).length === 0 || Boolean(subType)),
    }
  })
})

const elementPrimaryGroups = [
  { label: '非命题要素', tags: NON_PROPOSITION_TAGS },
  { label: '命题要素', tags: PROPOSITION_TAGS },
]

const relationDisplays = computed(() =>
  draftState.value ? relationDisplayList(draftState.value.relations, universe.value) : [],
)
const relationOriginalMap = computed(() =>
  draftState.value ? relationExpressions(draftState.value.relations, universe.value) : new Map<string, string>(),
)
const diagramElements = computed(() => universe.value.map(({ key, seq }) => ({ key, seq })))
const diagramLayout = computed<DiagramLayout | null>(
  () => (draftState.value?.layout as DiagramLayout | null) ?? null,
)

const adoptVersionId = ref('')
const startBaseId = ref('')
const splitInput = ref<string | number>('')
const builderKind = ref<RelationKind>('S')
const builderOperands = ref<RelationOperand[]>([])
const builderError = ref('')
const pendingDeleteKey = ref<string | null>(null)
const relationSourceChoice = ref<Record<string, string>>({})
const confirmRequestId = ref<string | null>(null)

const rejectOpen = ref(false)
const rejectTargetType = ref<AdjudicationCommentRequest['targetType']>('version')
const rejectTargetRef = ref('')
const rejectCommentText = ref('')
const rejectComments = ref<AdjudicationCommentRequest[]>([])
const rejectError = ref('')
const cancelOpen = ref(false)
const transferOpen = ref(false)
const transferExpertId = ref('')

const deleteDependents = computed<AnnotationRelation[]>(() => {
  if (!draftState.value || !pendingDeleteKey.value) return []
  return relationDependents(draftState.value.relations, pendingDeleteKey.value)
})

type CommentTargetType = AdjudicationCommentRequest['targetType']

const commentTargetOptions = computed<Array<{ value: string; label: string }>>(() => {
  const type = rejectTargetType.value
  if (type === 'version') {
    return submissions.value.map((submission) => ({
      value: submission.versionId,
      label: `${submission.authorName} · ${formatDateTime(submission.submittedAt)}`,
    }))
  }
  if (type === 'diffItem') {
    const options: Array<{ value: string; label: string }> = []
    for (const diff of currentCuttingDiffs.value) {
      options.push({ value: diff.id, label: `边界差异：位置 ${diff.position}` })
    }
    for (const diff of currentElementDiffs.value) {
      options.push({ value: diff.id, label: `要素差异：P${diff.seq}` })
    }
    for (const diff of currentRelationDiffs.value) {
      options.push({ value: diff.id, label: `关系差异：${diff.normalizedExpression}` })
    }
    return options
  }
  if (type === 'element') {
    return universe.value.map((element) => ({
      value: element.key,
      label: `P${element.seq}（${element.key}）`,
    }))
  }
  if (type === 'relation') {
    const keys = new Set<string>()
    for (const submission of submissions.value) {
      for (const relation of submission.relations ?? []) keys.add(relation.key)
    }
    for (const relation of draftState.value?.relations ?? []) keys.add(relation.key)
    return [...keys].map((key) => ({ value: key, label: key }))
  }
  if (type === 'unit') {
    const keys = new Set<string>()
    for (const submission of submissions.value) {
      for (const unit of submission.units ?? []) keys.add(unit.key)
    }
    for (const unit of detail.value?.preview?.cuttingUnits ?? []) keys.add(unit.key)
    return [...keys].map((key) => ({ value: key, label: key }))
  }
  return []
})

watch(rejectTargetType, () => {
  rejectTargetRef.value = commentTargetOptions.value[0]?.value ?? ''
  rejectError.value = ''
})
watch(commentTargetOptions, (options) => {
  if (!options.some((option) => option.value === rejectTargetRef.value)) {
    rejectTargetRef.value = options[0]?.value ?? ''
  }
})
watch(
  () => detail.value?.experts,
  (experts) => {
    if (!experts?.some((expert) => expert.id === transferExpertId.value)) {
      transferExpertId.value = experts?.[0]?.id ?? ''
    }
  },
  { immediate: true },
)

const finalPreview = computed(() =>
  detail.value?.status === 'confirmed' ? (detail.value.preview ?? null) : null,
)
const finalCuttingRows = computed(() => {
  if (!finalPreview.value) return []
  return [...finalPreview.value.cuttingUnits]
    .sort((left, right) => left.seq - right.seq)
    .map((unit) => ({
      key: unit.key,
      seq: unit.seq,
      text: excerpt(unit.start, unit.end),
      source: mappingText(`unit:${unit.key}`),
    }))
})
const finalElementRows = computed(() => {
  if (!finalPreview.value) return []
  return sortElementsBySeq(finalPreview.value.elements).map((element) => ({
    key: element.key,
    seq: element.seq,
    text: excerpt(element.start, element.end),
    label: elementTagLabel(element.primaryTag, element.subType),
    source: mappingText(`element:${element.key}`),
  }))
})
const finalRelationRows = computed(() => {
  if (!finalPreview.value) return []
  const preview = finalPreview.value
  const original = relationExpressions(preview.relations, preview.elements)
  const normalized = normalizedRelationExpressions(preview.relations, preview.elements)
  return preview.relations.map((relation) => ({
    key: relation.key,
    original: original.get(relation.key) ?? relation.key,
    normalized: normalized.get(relation.key) ?? '',
    source: mappingText(`relation:${relation.key}`),
  }))
})
const finalDiagramLayout = computed<DiagramLayout | null>(
  () => (finalPreview.value?.layout as DiagramLayout | null) ?? null,
)
const finalDiagramElements = computed(() =>
  finalPreview.value ? sortElementsBySeq(finalPreview.value.elements).map(({ key, seq }) => ({ key, seq })) : [],
)

function newRequestId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  } catch {
    // fall through
  }
  return `adj-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function formatDateTime(value: string): string {
  return value.replace('T', ' ').slice(0, 16)
}

function excerpt(start: number, end: number, max = 72): string {
  if (!document.value) return ''
  const text = document.value.fullText.slice(start, end)
  return text.length > max ? `${text.slice(0, max)}…` : text
}

function boundaryContext(position: number): string {
  if (!document.value) return ''
  const { fullText, reasoningStart, reasoningEnd } = document.value
  const before = fullText.slice(Math.max(reasoningStart, position - 12), position)
  const after = fullText.slice(position, Math.min(reasoningEnd, position + 12))
  return `${before}｜${after}`
}

function authorName(versionId: string): string {
  return submissions.value.find((submission) => submission.versionId === versionId)?.authorName ?? versionId
}

function authorNames(versionIds: ReadonlyArray<string> | null | undefined): string {
  if (!versionIds || versionIds.length === 0) return '—'
  return versionIds.map(authorName).join('、')
}

function submissionTime(versionId: string): string {
  return submissions.value.find((submission) => submission.versionId === versionId)?.submittedAt ?? ''
}

function relationExpressionFor(key: string): string {
  return relationOriginalMap.value.get(key) ?? key
}

function commentTypeLabel(type: CommentTargetType): string {
  if (type === 'version') return '整份结果'
  if (type === 'diffItem') return '差异项'
  if (type === 'element') return '要素'
  if (type === 'relation') return '关系'
  if (type === 'unit') return '切割单元'
  return type
}

function sourceTypeLabel(sourceType: string): string {
  if (sourceType === 'inherited') return '继承'
  if (sourceType === 'version') return '来源版本'
  if (sourceType === 'adjudicator') return '裁定者编辑'
  return sourceType
}

function mappingText(objectRef: string): string {
  const mapping = detail.value?.sourceMappings.find((item) => item.objectRef === objectRef)
  if (!mapping) return '—'
  return `${sourceTypeLabel(mapping.sourceType)}${mapping.sourceVersionId ? `（${mapping.sourceVersionId}）` : ''}`
}

function markDirty() {
  dirty.value = true
  notice.value = ''
}

function loadErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return '登录已失效，请重新登录。'
    if (error.status === 403) return '当前账号没有查看或操作本阶段裁定的权限（仅任务裁定者或移交后的专家可访问）。'
    if (error.status === 404) return '任务、文书或裁定记录不存在。'
    if (error.status === 409) return error.message || '当前阶段不是待裁定或裁定中状态。'
    return error.message
  }
  return error instanceof Error ? error.message : '无法加载裁定工作台，请稍后重试。'
}

function actionErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return '登录已失效，请重新登录。'
    if (error.status === 403) return '当前账号无权执行该裁定操作（可能已移交专家或不是当前裁定权人）。'
    if (error.status === 404) return '裁定记录不存在或已被移除。'
    if (error.code === 'ALREADY_CONFIRMED') return '本次裁定已确认采纳，不能再次修改。'
    if (error.code === 'CONSISTENCY_NOT_QUALIFIED') {
      return error.message || '切割阶段最低两两一致率必须严格超过 80%，当前未达标。'
    }
    if (error.code === 'STAGE_LOCKED') return '当前阶段已锁定，本次操作未生效。'
    if (error.code === 'STAGE_MISMATCH') return '当前阶段状态已变化，请返回我的任务后重新进入。'
    return error.message || fallback
  }
  return error instanceof Error ? error.message : fallback
}

function applyDetail(next: AdjudicationDetail, keepNotice = false) {
  detail.value = next
  draftState.value = stateFromDetail(
    next,
    pending.value ? elementUniverseFromPending(pending.value) : [],
  )
  adoptVersionId.value = next.baseVersionId ?? next.submissions[0]?.versionId ?? ''
  dirty.value = false
  editError.value = ''
  builderError.value = ''
  builderOperands.value = []
  pendingDeleteKey.value = null
  rejectOpen.value = false
  cancelOpen.value = false
  transferOpen.value = false
  if (!keepNotice) notice.value = ''
}

async function loadCommentsQuietly() {
  if (!detail.value) return
  try {
    const result = await listAdjudicationComments(detail.value.id, token.value)
    comments.value = result.comments
  } catch {
    comments.value = []
  }
}

async function refreshDetailQuietly() {
  if (!detail.value) return
  try {
    const refreshed = await getAdjudication(detail.value.id, token.value)
    applyDetail(refreshed, true)
  } catch {
    // 刷新失败时保留当前页面与错误提示，不覆盖用户可读信息。
  }
}

async function load() {
  const sequence = ++loadSequence
  loadState.value = 'loading'
  loadError.value = ''
  notice.value = ''
  actionError.value = ''
  editError.value = ''
  pending.value = null
  detail.value = null
  draftState.value = null
  dirty.value = false
  comments.value = []
  confirmRequestId.value = null
  try {
    const data = await getPendingAdjudication(props.taskId, props.docId, stage.value, token.value)
    if (sequence !== loadSequence) return
    pending.value = data
    startBaseId.value = data.defaultBaseVersionId ?? data.submissions[0]?.versionId ?? ''
    if (data.stageStatus === 'adjudicating' && data.activeAdjudicationId) {
      const detailData = await getAdjudication(data.activeAdjudicationId, token.value)
      if (sequence !== loadSequence) return
      applyDetail(detailData)
      await loadCommentsQuietly()
    }
    loadState.value = 'ready'
  } catch (error) {
    if (sequence !== loadSequence) return
    loadError.value = loadErrorMessage(error)
    loadState.value = 'error'
  }
}

async function startNow() {
  if (!pending.value || busyAction.value) return
  busyAction.value = 'start'
  actionError.value = ''
  try {
    const payload: Parameters<typeof startAdjudication>[0] = {
      taskId: props.taskId,
      docId: props.docId,
      stage: stage.value,
      requestId: newRequestId(),
    }
    if (startBaseId.value) payload.baseVersionId = startBaseId.value
    const created = await startAdjudication(payload, token.value)
    pending.value = null
    applyDetail(created)
    loadState.value = 'ready'
    notice.value = '已开始裁定：标注提交已锁定，已创建裁定草稿。可对比差异、逐项拼装并保存草稿。'
    await loadCommentsQuietly()
  } catch (error) {
    actionError.value = actionErrorMessage(error, '开始裁定失败，请稍后重试。')
  } finally {
    busyAction.value = ''
  }
}

async function persistDraft(silent = false): Promise<boolean> {
  if (!detail.value || !draftState.value || !canWrite.value || busyAction.value) return false
  busyAction.value = 'save'
  actionError.value = ''
  editError.value = ''
  try {
    const updated = await saveAdjudicationDraft(
      detail.value.id,
      buildDraftPayload(stage.value, draftState.value),
      token.value,
    )
    const previousId = detail.value.id
    applyDetail(updated, silent)
    if (updated.id === previousId && !silent) notice.value = '裁定草稿已保存，可稍后继续。'
    return true
  } catch (error) {
    actionError.value = actionErrorMessage(error, '保存裁定草稿失败，请稍后重试。')
    if (error instanceof ApiRequestError && error.code === 'ALREADY_CONFIRMED') {
      await refreshDetailQuietly()
    }
    return false
  } finally {
    busyAction.value = ''
  }
}

async function submitConfirm() {
  if (!detail.value || !draftState.value || !canWrite.value || busyAction.value) return
  if (confirmBlockedReason.value) {
    actionError.value = confirmBlockedReason.value
    return
  }
  busyAction.value = 'confirm'
  actionError.value = ''
  editError.value = ''
  try {
    const saved = await saveAdjudicationDraft(
      detail.value.id,
      buildDraftPayload(stage.value, draftState.value),
      token.value,
    )
    detail.value = saved
    draftState.value = stateFromDetail(
      saved,
      pending.value ? elementUniverseFromPending(pending.value) : [],
    )
    dirty.value = false
    const requestId = confirmRequestId.value ?? newRequestId()
    confirmRequestId.value = requestId
    const response = await confirmAdjudication(detail.value.id, requestId, token.value)
    confirmRequestId.value = null
    const refreshed = await getAdjudication(detail.value.id, token.value)
    applyDetail(refreshed, true)
    notice.value =
      response.nextStage === 'completed'
        ? `已确认采纳：裁定版本 ${response.adjudicationVersionId}，所有文书已完成，任务进入可查看结果状态。`
        : `已确认采纳：裁定版本 ${response.adjudicationVersionId}，阶段推进至${stageLabel(response.nextStage)}标注。`
    await loadCommentsQuietly()
  } catch (error) {
    actionError.value = actionErrorMessage(error, '确认采纳失败，请稍后重试。')
    if (error instanceof ApiRequestError && error.code === 'ALREADY_CONFIRMED') {
      await refreshDetailQuietly()
    }
  } finally {
    busyAction.value = ''
  }
}

function openReject() {
  rejectOpen.value = true
  cancelOpen.value = false
  transferOpen.value = false
  rejectError.value = ''
  rejectComments.value = []
  rejectCommentText.value = ''
  rejectTargetType.value = 'version'
  rejectTargetRef.value = commentTargetOptions.value[0]?.value ?? ''
}

function cancelReject() {
  rejectOpen.value = false
  rejectError.value = ''
  rejectComments.value = []
  rejectCommentText.value = ''
}

function addRejectComment() {
  rejectError.value = ''
  const text = rejectCommentText.value.trim()
  if (!rejectTargetRef.value) {
    rejectError.value = '请选择批注目标。'
    return
  }
  if (!text) {
    rejectError.value = '请输入批注内容。'
    return
  }
  if (text.length > 2000) {
    rejectError.value = '批注内容不能超过 2000 个字符。'
    return
  }
  if (!commentTargetOptions.value.some((option) => option.value === rejectTargetRef.value)) {
    rejectError.value = '批注目标不属于本次裁定对象。'
    return
  }
  rejectComments.value = [
    ...rejectComments.value,
    { targetType: rejectTargetType.value, targetRef: rejectTargetRef.value, text },
  ]
  rejectCommentText.value = ''
}

function removeRejectComment(index: number) {
  rejectComments.value = rejectComments.value.filter((_, position) => position !== index)
}

async function submitReject() {
  if (!detail.value || !canWrite.value || busyAction.value) return
  if (rejectCommentText.value.trim()) {
    rejectError.value = '还有未添加的批注内容：请先点击“添加批注”，或清空输入框后再确认打回。'
    return
  }
  busyAction.value = 'reject'
  actionError.value = ''
  editError.value = ''
  try {
    await rejectAdjudication(
      detail.value.id,
      rejectComments.value.map((comment) => ({ ...comment })),
      token.value,
    )
    const refreshed = await getAdjudication(detail.value.id, token.value)
    applyDetail(refreshed, true)
    notice.value = '已全部打回：阶段回到标注中，标注提交解锁，本次裁定草稿作废，批注已发送给标注员。'
    await loadCommentsQuietly()
  } catch (error) {
    actionError.value = actionErrorMessage(error, '打回失败，请稍后重试。')
  } finally {
    busyAction.value = ''
  }
}

function openCancel() {
  cancelOpen.value = true
  rejectOpen.value = false
  transferOpen.value = false
}

async function submitCancel() {
  if (!detail.value || !canWrite.value || busyAction.value) return
  busyAction.value = 'cancel'
  actionError.value = ''
  try {
    await cancelAdjudication(detail.value.id, token.value)
    const refreshed = await getAdjudication(detail.value.id, token.value)
    applyDetail(refreshed, true)
    notice.value = '已取消本次裁定：阶段回到标注中，提交解锁，裁定草稿作废（不产生批注）。'
    await loadCommentsQuietly()
  } catch (error) {
    actionError.value = actionErrorMessage(error, '取消裁定失败，请稍后重试。')
  } finally {
    busyAction.value = ''
  }
}

function openTransfer() {
  transferOpen.value = true
  cancelOpen.value = false
  rejectOpen.value = false
  if (!detail.value?.experts?.some((expert) => expert.id === transferExpertId.value)) {
    transferExpertId.value = detail.value?.experts?.[0]?.id ?? ''
  }
}

async function submitTransfer() {
  if (!detail.value || !canWrite.value || !canTransfer.value || busyAction.value) return
  if (!transferExpertId.value) {
    actionError.value = '请选择要移交的任务专家。'
    return
  }
  busyAction.value = 'transfer'
  actionError.value = ''
  try {
    const expert = detail.value.experts.find((item) => item.id === transferExpertId.value)
    await transferAdjudication(detail.value.id, transferExpertId.value, token.value)
    const refreshed = await getAdjudication(detail.value.id, token.value)
    applyDetail(refreshed, true)
    notice.value = `已移交给专家 ${expert?.name ?? transferExpertId.value}。原裁定者不再操作该阶段，由专家继续裁定。`
    await loadCommentsQuietly()
  } catch (error) {
    actionError.value = actionErrorMessage(error, '移交专家失败，请稍后重试。')
  } finally {
    busyAction.value = ''
  }
}

function chooseCuttingBoundary(
  diff: AdjudicationPending['cuttingBoundaryDiffs'][number],
  include: boolean,
) {
  if (!canWrite.value || !draftState.value || busyAction.value) return
  draftState.value = selectCuttingBoundary(draftState.value, diff, include)
  markDirty()
}

function currentCuttingInclude(diff: AdjudicationPending['cuttingBoundaryDiffs'][number]): boolean {
  return draftState.value ? cuttingBoundaryCurrentInclude(draftState.value, diff) : false
}

function applyManualSplit() {
  if (!canWrite.value || !draftState.value || !document.value || busyAction.value) return
  editError.value = ''
  const raw = String(splitInput.value ?? '').trim()
  const position = Number(raw)
  if (!raw || !Number.isInteger(position)) {
    editError.value = '请输入整数位置（UTF-16 偏移）。'
    return
  }
  if (position <= document.value.reasoningStart || position >= document.value.reasoningEnd) {
    editError.value = `拆分位置必须位于裁判理由范围内部（${document.value.reasoningStart}–${document.value.reasoningEnd}）。`
    return
  }
  if (!draftState.value.units.some((unit) => unit.start < position && position < unit.end)) {
    editError.value = '拆分位置必须落在某个现有单元内部（不能是已有边界）。'
    return
  }
  draftState.value = applyCuttingSplit(draftState.value, position)
  splitInput.value = ''
  markDirty()
}

function mergeCuttingAt(position: number) {
  if (!canWrite.value || !draftState.value || busyAction.value) return
  draftState.value = applyCuttingMerge(draftState.value, position)
  editError.value = ''
  markDirty()
}

function onElementPrimaryChange(key: string, event: Event) {
  if (!canWrite.value || !draftState.value || busyAction.value) return
  const value = (event.target as HTMLSelectElement).value
  draftState.value = applyElementLabels(draftState.value, key, value || null, undefined)
  markDirty()
}

function onElementSubTypeChange(key: string, event: Event) {
  if (!canWrite.value || !draftState.value || busyAction.value) return
  const value = (event.target as HTMLSelectElement).value
  const current = draftState.value.elements.find((element) => element.key === key)
  draftState.value = applyElementLabels(draftState.value, key, current?.primaryTag ?? null, value || null)
  markDirty()
}

function chooseElementOption(diff: AdjudicationElementDiff, optionIndex: number) {
  if (!canWrite.value || !draftState.value || busyAction.value) return
  draftState.value = selectElementOption(draftState.value, diff, optionIndex, baseSubmission.value)
  markDirty()
}

function currentElementOption(diff: AdjudicationElementDiff): number {
  return draftState.value ? elementCurrentOptionIndex(draftState.value, diff) : -1
}

function relationSourceVersion(diff: AdjudicationRelationDiff): string {
  return relationSourceChoice.value[diff.id] ?? diff.versionIds[0] ?? ''
}

function onRelationSourceChange(diff: AdjudicationRelationDiff, event: Event) {
  const value = (event.target as HTMLSelectElement).value
  relationSourceChoice.value = { ...relationSourceChoice.value, [diff.id]: value }
}

function chooseRelationInclude(diff: AdjudicationRelationDiff) {
  if (!canWrite.value || !draftState.value || busyAction.value) return
  const versionId = relationSourceVersion(diff)
  const source = findSubmission(detail.value?.submissions ?? [], versionId)
  if (!source) {
    editError.value = '请选择包含该关系的提交版本。'
    return
  }
  editError.value = ''
  draftState.value = includeRelationFromSubmission(draftState.value, diff, source, universe.value)
  markDirty()
}

function chooseRelationExclude(diff: AdjudicationRelationDiff) {
  if (!canWrite.value || !draftState.value || busyAction.value) return
  editError.value = ''
  draftState.value = excludeRelationExpression(draftState.value, diff, universe.value)
  markDirty()
}

function resetRelationToBase(diff: AdjudicationRelationDiff) {
  if (!canWrite.value || !draftState.value || busyAction.value) return
  editError.value = ''
  draftState.value = resetRelationDiff(draftState.value, diff, baseSubmission.value, universe.value)
  markDirty()
}

function currentRelationInclude(diff: AdjudicationRelationDiff): boolean {
  return draftState.value
    ? relationDiffCurrentInclude(draftState.value, diff, baseSubmission.value, universe.value)
    : false
}

function isOperandSelected(operand: RelationOperand): boolean {
  return builderOperands.value.some((item) => item.kind === operand.kind && item.key === operand.key)
}

function toggleOperand(operand: RelationOperand) {
  if (!canWrite.value || busyAction.value) return
  builderError.value = ''
  if (isOperandSelected(operand)) {
    builderOperands.value = builderOperands.value.filter(
      (item) => !(item.kind === operand.kind && item.key === operand.key),
    )
  } else {
    builderOperands.value = [...builderOperands.value, { kind: operand.kind, key: operand.key }]
  }
}

function removeOperandAt(index: number) {
  if (!canWrite.value || busyAction.value) return
  builderOperands.value = builderOperands.value.filter((_, position) => position !== index)
}

function clearBasket() {
  builderOperands.value = []
  builderError.value = ''
}

function builderOperandLabel(operand: RelationOperand): string {
  if (operand.kind === 'element') {
    const element = universe.value.find((item) => item.key === operand.key)
    return element ? `P${element.seq}` : operand.key
  }
  return relationExpressionFor(operand.key)
}

function addManualRelation() {
  if (!canWrite.value || !draftState.value || busyAction.value) return
  builderError.value = ''
  if (!builderOperands.value.length) {
    builderError.value = '请先选择至少一个操作数。'
    return
  }
  const relation: AnnotationRelation = {
    key: nextRelationKey(draftState.value.relations.map((item) => item.key)),
    kind: builderKind.value,
    operands: builderOperands.value.map((operand) => ({ kind: operand.kind, key: operand.key })),
  }
  const issues = validateRelations([...draftState.value.relations, relation], universe.value)
  if (issues.length) {
    builderError.value = issues[0]
    return
  }
  draftState.value = applyRelationAdd(draftState.value, relation, universe.value)
  builderOperands.value = []
  markDirty()
}

function requestDeleteRelation(key: string) {
  if (!canWrite.value || !draftState.value || busyAction.value) return
  if (relationDependents(draftState.value.relations, key).length > 0) {
    pendingDeleteKey.value = key
    return
  }
  draftState.value = applyRelationDelete(draftState.value, key)
  pendingDeleteKey.value = null
  markDirty()
}

function confirmDeleteRelation() {
  if (!canWrite.value || !draftState.value || !pendingDeleteKey.value || busyAction.value) return
  draftState.value = applyRelationDelete(draftState.value, pendingDeleteKey.value)
  pendingDeleteKey.value = null
  markDirty()
}

function cancelDeleteRelation() {
  pendingDeleteKey.value = null
}

function onDiagramLayoutUpdate(layout: DiagramLayout) {
  if (!canWrite.value || !draftState.value || busyAction.value) return
  draftState.value = {
    ...draftState.value,
    adoptedVersionId: null,
    layout: layout as unknown as Record<string, unknown>,
  }
  markDirty()
}

function adoptSelected() {
  if (!canWrite.value || !draftState.value || busyAction.value) return
  editError.value = ''
  const submission = findSubmission(submissions.value, adoptVersionId.value)
  if (!submission) {
    editError.value = '请选择要整份采纳的提交版本。'
    return
  }
  draftState.value = adoptSubmission(draftState.value, stage.value, submission, universe.value)
  markDirty()
  notice.value = `已整份采纳 ${submission.authorName} 的提交版本；保存草稿或确认后生效，对象来源由服务端在确认时推导。`
}

watch(
  () => [props.taskId, props.docId, props.stage],
  () => {
    void load()
  },
)
onMounted(() => void load())
</script>

<template>
  <section class="stage-page adj-page" aria-labelledby="adj-workbench-title">
    <RouterLink class="stage-back" to="/my-tasks">← 返回我的任务</RouterLink>

    <PageState v-if="loadState === 'loading'" kind="loading" title="正在加载裁定内容…" />
    <PageState
      v-else-if="loadState === 'error'"
      kind="error"
      title="裁定工作台加载失败"
      :description="loadError"
      @retry="load"
    />

    <template v-else-if="document">
      <header class="adj-head">
        <div>
          <p class="stage-eyebrow">ADJUDICATION WORKBENCH</p>
          <h1 id="adj-workbench-title">{{ document.name }}</h1>
          <p class="adj-head-meta">
            <span class="stage-chip">{{ stageLabel(stage) }}阶段</span>
            <span
              class="stage-badge"
              :class="
                detail
                  ? detail.status === 'confirmed'
                    ? 'is-success'
                    : detail.status === 'draft'
                      ? 'is-progress'
                      : 'is-neutral'
                  : 'is-progress'
              "
            >
              {{ detail ? statusLabel : '待裁定 · 尚未锁定' }}
            </span>
            <span v-if="detail">{{ stageStatusLabel }}</span>
            <template v-if="detail">
              <span>裁定者：{{ detail.adjudicatorName }}</span>
              <span v-if="detail.transferredExpertName">
                已移交专家：{{ detail.transferredExpertName }}
                <template v-if="detail.transferredAt">（{{ formatDateTime(detail.transferredAt) }}）</template>
              </span>
              <span>基底：{{ baseSubmission?.authorName ?? '—' }}</span>
            </template>
            <template v-else-if="pending">
              <span>共 {{ pending.submissions.length }} 份提交</span>
            </template>
          </p>
        </div>
      </header>

      <p v-if="notice" class="stage-alert is-success adj-banner" role="status">{{ notice }}</p>
      <p v-if="actionError" class="stage-alert is-error adj-banner" role="alert">{{ actionError }}</p>
      <p v-if="editError" class="stage-alert is-warning adj-banner" role="alert">{{ editError }}</p>

      <template v-if="detail">
        <p v-if="detail.status !== 'draft'" class="stage-alert is-warning adj-banner" role="status">
          <template v-if="detail.status === 'confirmed'">
            本次裁定已确认采纳，阶段已推进；以下为冻结的裁定结果与来源映射，不可再编辑、取消或打回。
          </template>
          <template v-else-if="detail.status === 'rejected'">
            本次裁定已全部打回，裁定草稿作废，阶段回到标注中；标注员重新提交后可再次开始裁定。
          </template>
          <template v-else>
            本次裁定已取消，裁定草稿作废，阶段回到标注中；需要重新开始裁定才能再次锁定。
          </template>
        </p>
        <p v-else-if="!canWrite" class="stage-alert is-warning adj-banner" role="status">
          <template v-if="transferredExpertId">
            本阶段已移交给专家 {{ detail.transferredExpertName ?? '' }}，仅该专家可继续操作，当前账号只有查看权限。
          </template>
          <template v-else>当前账号不是本阶段裁定权人，只有查看权限。</template>
        </p>
        <p v-else-if="isExpertView" class="stage-alert is-success adj-banner" role="status">
          你已获得本阶段裁定权（由 {{ detail.adjudicatorName }} 移交）；专家不能再次移交。
        </p>
      </template>
      <p v-else-if="pending" class="adj-note">
        开始裁定前可查看全部提交、并排对比与一致率，不会改变标注数据。开始裁定后将锁定本阶段全部标注提交并创建裁定草稿。
      </p>

      <!-- 一致率与提交列表（待裁定与裁定中共用） -->
      <div v-if="consistency" class="adj-overview">
        <section class="adj-card" aria-labelledby="adj-consistency-title">
          <p class="stage-eyebrow">CONSISTENCY</p>
          <h2 id="adj-consistency-title">一致率与门槛</h2>
          <dl class="adj-consistency-facts">
            <div>
              <dt>有效提交</dt>
              <dd>{{ consistency.submissionCount }} 份</dd>
            </div>
            <div>
              <dt>两两最低一致率</dt>
              <dd data-testid="consistency-min">{{ consistencyRateText(consistency.minimum) }}</dd>
            </div>
            <div>
              <dt>两两平均一致率</dt>
              <dd>{{ consistencyRateText(consistency.average) }}</dd>
            </div>
            <div v-if="stage === 'cutting'">
              <dt>切割确认门槛</dt>
              <dd>
                <span v-if="consistency.submissionCount < 2" class="stage-hint">少于 2 份提交，不计算门槛</span>
                <span v-else-if="consistency.cuttingThresholdMet" class="adj-ok">严格超过 80%，达标</span>
                <span v-else class="adj-bad">未严格超过 80%，不可确认</span>
              </dd>
            </div>
          </dl>
          <ul v-if="consistency.pairwise.length" class="adj-pair-list">
            <li v-for="pair in consistency.pairwise" :key="`${pair.leftVersionId}-${pair.rightVersionId}`">
              {{ authorName(pair.leftVersionId) }} ↔ {{ authorName(pair.rightVersionId) }}：{{ consistencyRateText(pair.score) }}
            </li>
          </ul>
          <p v-if="stage !== 'cutting'" class="stage-hint">要素/关系阶段无量化确认门槛，一致率仅作参考；至少 1 份有效提交即可采纳或打回。</p>
        </section>

        <section class="adj-card" aria-labelledby="adj-submissions-title">
          <p class="stage-eyebrow">SUBMISSIONS</p>
          <h2 id="adj-submissions-title">本阶段提交版本</h2>
          <ul class="adj-submission-list">
            <li
              v-for="submission in submissions"
              :key="submission.versionId"
              :data-submission-version="submission.versionId"
            >
              <strong>{{ submission.authorName }}</strong>
              <span class="stage-hint">提交于 {{ formatDateTime(submission.submittedAt) }}</span>
              <span v-if="submission.versionId === baseVersionId" class="stage-chip">基底</span>
            </li>
          </ul>
        </section>
      </div>

      <AdjudicationComparePanel
        v-if="submissions.length && document"
        :stage="stage"
        :document="document"
        :submissions="submissions"
        :cutting-diffs="currentCuttingDiffs"
        :element-diffs="currentElementDiffs"
        :relation-diffs="currentRelationDiffs"
        :universe="unifiedElements"
        :base-version-id="compareBaseId"
        :initial-left="compareBaseId ?? ''"
      />

      <!-- 待裁定：开始裁定 -->
      <section
        v-if="!detail && pending"
        class="adj-card adj-start"
        aria-labelledby="adj-start-title"
      >
        <p class="stage-eyebrow">START ADJUDICATION</p>
        <h2 id="adj-start-title">开始裁定</h2>
        <p class="stage-hint">
          基底版本决定默认拼装内容与“继承”来源；未指定时切割阶段默认取两两平均边界一致率最高的一份（平局取最近提交），要素/关系阶段默认取最近提交。
        </p>
        <div class="adj-start-row">
          <label class="adj-field">
            <span>基底版本</span>
            <select v-model="startBaseId" data-testid="base-version" :disabled="busyAction !== ''">
              <option
                v-for="submission in pending.submissions"
                :key="submission.versionId"
                :value="submission.versionId"
              >
                {{ submission.authorName }} · {{ formatDateTime(submission.submittedAt) }}
                {{ submission.versionId === pending.defaultBaseVersionId ? '（推荐默认）' : '' }}
              </option>
            </select>
          </label>
          <button
            type="button"
            class="stage-button is-primary"
            data-testid="start-adjudication"
            :disabled="busyAction !== ''"
            @click="startNow"
          >
            {{ busyAction === 'start' ? '正在开始…' : '开始裁定' }}
          </button>
        </div>
        <p class="stage-hint">开始后同一阶段不可再次开始；标注员提交将返回锁定状态，草稿建立后可保存、确认、打回、取消或移交专家。</p>
      </section>

      <!-- 裁定详情：拼装、操作与最终结果 -->
      <template v-else-if="detail">
        <template v-if="detail.status === 'draft' && draftState">
          <section class="adj-card adj-assembly" aria-labelledby="adj-assembly-title">
            <header class="adj-section-head">
              <div>
                <p class="stage-eyebrow">ASSEMBLY</p>
                <h2 id="adj-assembly-title">拼装与编辑</h2>
                <p class="stage-hint">{{ stageShortHint(stage) }}。</p>
              </div>
              <div class="adj-adopt">
                <label class="adj-field">
                  <span>整份采纳</span>
                  <select v-model="adoptVersionId" data-testid="adopt-version" :disabled="!canWrite || busyAction !== ''">
                    <option v-for="submission in submissions" :key="submission.versionId" :value="submission.versionId">
                      {{ submission.authorName }} · {{ formatDateTime(submission.submittedAt) }}
                      {{ submission.versionId === baseVersionId ? '（基底）' : '' }}
                    </option>
                  </select>
                </label>
                <button
                  type="button"
                  class="stage-button is-secondary is-small"
                  data-testid="adopt-submission"
                  :disabled="!canWrite || busyAction !== ''"
                  @click="adoptSelected"
                >
                  整份采纳该版本
                </button>
              </div>
            </header>

            <p v-if="draftState.adoptedVersionId" class="stage-alert is-success adj-banner" role="status">
              当前结果已整份采纳“{{ authorName(draftState.adoptedVersionId) }}”的版本；对象来源将在确认时由服务端按来源规则推导。
            </p>
            <p
              v-if="allConsistent && consistency && consistency.submissionCount >= 2"
              class="stage-alert is-success adj-banner"
              role="status"
            >
              全部结果一致：各提交内容没有差异，可直接确认采纳。
            </p>
            <p
              v-if="consistency && consistency.submissionCount === 1"
              class="stage-hint"
            >
              仅有一份提交：可直接确认、打回或整份采纳。
            </p>

            <!-- 切割拼装 -->
            <div v-if="stage === 'cutting'" class="adj-editor">
              <section aria-labelledby="adj-cut-diff-title">
                <h3 id="adj-cut-diff-title">边界差异</h3>
                <p v-if="!currentCuttingDiffs.length" class="stage-hint">
                  各版本边界一致，沿用基底内容；仍可手动拆分或合并单元。
                </p>
                <ul v-else class="adj-diff-list">
                  <li
                    v-for="diff in currentCuttingDiffs"
                    :key="diff.id"
                    class="adj-diff-card"
                    :data-cutting-diff="diff.position"
                  >
                    <div class="adj-diff-head">
                      <strong>边界位置 {{ diff.position }}</strong>
                      <span class="stage-chip">
                        {{ currentCuttingInclude(diff) ? '当前：包含该边界' : '当前：不包含该边界' }}
                      </span>
                    </div>
                    <p class="adj-diff-context">“{{ boundaryContext(diff.position) }}”</p>
                    <p class="stage-hint">
                      包含：{{ authorNames(diff.versionIdsWith) }}；不含：{{ authorNames(diff.versionIdsWithout) }}
                    </p>
                    <div class="adj-choice-row">
                      <button
                        type="button"
                        class="stage-button is-secondary is-small"
                        :class="{ 'is-selected': currentCuttingInclude(diff) }"
                        :aria-pressed="currentCuttingInclude(diff)"
                        data-testid="cutting-include"
                        :disabled="!canWrite || busyAction !== ''"
                        @click="chooseCuttingBoundary(diff, true)"
                      >
                        包含该边界（拆分）
                      </button>
                      <button
                        type="button"
                        class="stage-button is-secondary is-small"
                        :class="{ 'is-selected': !currentCuttingInclude(diff) }"
                        :aria-pressed="!currentCuttingInclude(diff)"
                        data-testid="cutting-exclude"
                        :disabled="!canWrite || busyAction !== ''"
                        @click="chooseCuttingBoundary(diff, false)"
                      >
                        不包含（合并）
                      </button>
                    </div>
                  </li>
                </ul>
              </section>

              <section aria-labelledby="adj-cut-manual-title">
                <h3 id="adj-cut-manual-title">手动校正</h3>
                <div class="adj-inline-form">
                  <label class="adj-field">
                    <span>拆分位置（UTF-16 偏移，范围 {{ document.reasoningStart }}–{{ document.reasoningEnd }}）</span>
                    <input
                      v-model="splitInput"
                      type="number"
                      inputmode="numeric"
                      data-testid="split-position"
                      placeholder="输入现有单元内部位置"
                      :disabled="!canWrite || busyAction !== ''"
                    />
                  </label>
                  <button
                    type="button"
                    class="stage-button is-secondary is-small"
                    data-testid="apply-split"
                    :disabled="!canWrite || busyAction !== ''"
                    @click="applyManualSplit"
                  >
                    在该位置拆分
                  </button>
                </div>
                <ol class="adj-unit-list">
                  <li
                    v-for="row in cuttingUnitRows"
                    :key="`${row.start}-${row.end}`"
                    class="adj-unit-row"
                  >
                    <span class="adj-unit-index">单元 {{ row.index + 1 }}</span>
                    <span class="adj-unit-range">{{ row.start }}–{{ row.end }}</span>
                    <span class="adj-unit-text">{{ row.text }}</span>
                    <button
                      v-if="row.index < draftState.units.length - 1"
                      type="button"
                      class="stage-button is-quiet is-small"
                      data-testid="merge-unit"
                      :disabled="!canWrite || busyAction !== ''"
                      @click="mergeCuttingAt(row.end)"
                    >
                      与下一单元合并
                    </button>
                  </li>
                </ol>
                <p class="stage-hint">
                  当前拼装结果：{{ draftState.units.length }} 个单元，需无损覆盖裁判理由范围
                  {{ document.reasoningStart }}–{{ document.reasoningEnd }}。
                </p>
              </section>
            </div>

            <!-- 要素拼装 -->
            <div v-else-if="stage === 'element'" class="adj-editor">
              <section aria-labelledby="adj-el-diff-title">
                <h3 id="adj-el-diff-title">标签差异</h3>
                <p v-if="!currentElementDiffs.length" class="stage-hint">
                  各版本标签一致，沿用基底内容；仍可在下方逐项调整标签。
                </p>
                <ul v-else class="adj-diff-list">
                  <li
                    v-for="diff in currentElementDiffs"
                    :key="diff.id"
                    class="adj-diff-card"
                    :data-element-diff="diff.key"
                  >
                    <div class="adj-diff-head">
                      <strong>P{{ diff.seq }} 标签差异</strong>
                      <span class="stage-chip">{{ diff.key }}</span>
                    </div>
                    <div class="adj-choice-row">
                      <button
                        v-for="(option, optionIndex) in diff.options"
                        :key="optionIndex"
                        type="button"
                        class="stage-button is-secondary is-small"
                        :class="{ 'is-selected': currentElementOption(diff) === optionIndex }"
                        :aria-pressed="currentElementOption(diff) === optionIndex"
                        data-testid="element-option"
                        :data-option-index="optionIndex"
                        :disabled="!canWrite || busyAction !== ''"
                        @click="chooseElementOption(diff, optionIndex)"
                      >
                        {{ elementTagLabel(option.primaryTag, option.subType) }}（{{ authorNames(option.versionIds) }}）
                      </button>
                      <button
                        type="button"
                        class="stage-button is-quiet is-small"
                        :class="{ 'is-selected': currentElementOption(diff) < 0 }"
                        :aria-pressed="currentElementOption(diff) < 0"
                        data-testid="element-base-option"
                        :disabled="!canWrite || busyAction !== ''"
                        @click="chooseElementOption(diff, -1)"
                      >
                        沿用基底
                      </button>
                    </div>
                  </li>
                </ul>
              </section>
              <section aria-labelledby="adj-el-list-title">
                <h3 id="adj-el-list-title">要素标签（边界只读）</h3>
                <p class="stage-hint">只能调整一级/二级标签，不能增删要素或修改边界、顺序。</p>
                <ol class="adj-element-list">
                  <li
                    v-for="row in elementRows"
                    :key="row.key"
                    class="adj-element-row"
                    :class="{
                      'is-incomplete': row.primaryTag && !row.complete,
                      'is-unassigned': !row.primaryTag,
                    }"
                  >
                    <div class="adj-element-main">
                      <span class="adj-unit-index">P{{ row.seq }}</span>
                      <span class="adj-unit-text">{{ row.text }}</span>
                      <span class="adj-element-state">
                        {{ row.complete ? '已标注' : row.primaryTag ? '缺少子类型' : '待分配' }}
                      </span>
                    </div>
                    <div class="adj-element-controls">
                      <label class="adj-field adj-field-compact">
                        <span class="adj-visually-hidden">P{{ row.seq }} 一级标签</span>
                        <select
                          :value="row.primaryTag ?? ''"
                          :data-element-primary="row.key"
                          :disabled="!canWrite || busyAction !== ''"
                          @change="onElementPrimaryChange(row.key, $event)"
                        >
                          <option value="">待分配</option>
                          <optgroup
                            v-for="group in elementPrimaryGroups"
                            :key="group.label"
                            :label="group.label"
                          >
                            <option v-for="tag in group.tags" :key="tag.code" :value="tag.code">
                              {{ tag.code }} {{ tag.name }}
                            </option>
                          </optgroup>
                        </select>
                      </label>
                      <label class="adj-field adj-field-compact">
                        <span class="adj-visually-hidden">P{{ row.seq }} 二级标签</span>
                        <select
                          :value="row.subType ?? ''"
                          :data-element-subtype="row.key"
                          :disabled="
                            !canWrite || busyAction !== '' || allowedSubTypes(row.primaryTag).length === 0
                          "
                          @change="onElementSubTypeChange(row.key, $event)"
                        >
                          <option value="">
                            {{ allowedSubTypes(row.primaryTag).length ? '选择二级标签' : '无二级标签' }}
                          </option>
                          <option
                            v-for="code in allowedSubTypes(row.primaryTag)"
                            :key="code"
                            :value="code"
                          >
                            {{ code }} {{ subTypeName(code) }}
                          </option>
                        </select>
                      </label>
                    </div>
                  </li>
                </ol>
              </section>
            </div>

            <!-- 关系拼装 -->
            <div v-else class="adj-editor">
              <section aria-labelledby="adj-rel-diff-title">
                <h3 id="adj-rel-diff-title">关系差异</h3>
                <p v-if="!currentRelationDiffs.length" class="stage-hint">
                  各版本关系一致，沿用基底内容；仍可在下方手动新增或删除关系。
                </p>
                <ul v-else class="adj-diff-list">
                  <li
                    v-for="diff in currentRelationDiffs"
                    :key="diff.id"
                    class="adj-diff-card"
                    :data-relation-diff="diff.id"
                  >
                    <div class="adj-diff-head">
                      <strong><code>{{ diff.normalizedExpression }}</code></strong>
                      <span class="stage-chip">
                        {{ currentRelationInclude(diff) ? '当前结果包含' : '当前结果不包含' }}
                      </span>
                    </div>
                    <p class="stage-hint">出现在版本：{{ authorNames(diff.versionIds) }}</p>
                    <div class="adj-choice-row">
                      <label class="adj-field adj-field-compact">
                        <span class="adj-visually-hidden">来源版本</span>
                        <select
                          data-testid="relation-source"
                          :value="relationSourceVersion(diff)"
                          :disabled="!canWrite || busyAction !== ''"
                          @change="onRelationSourceChange(diff, $event)"
                        >
                          <option v-for="versionId in diff.versionIds" :key="versionId" :value="versionId">
                            {{ authorName(versionId) }} · {{ formatDateTime(submissionTime(versionId)) }}
                          </option>
                        </select>
                      </label>
                      <button
                        type="button"
                        class="stage-button is-secondary is-small"
                        data-testid="relation-include"
                        :disabled="!canWrite || busyAction !== '' || currentRelationInclude(diff)"
                        @click="chooseRelationInclude(diff)"
                      >
                        采用该关系
                      </button>
                      <button
                        type="button"
                        class="stage-button is-secondary is-small"
                        data-testid="relation-exclude"
                        :disabled="!canWrite || busyAction !== '' || !currentRelationInclude(diff)"
                        @click="chooseRelationExclude(diff)"
                      >
                        不包含（移除）
                      </button>
                      <button
                        type="button"
                        class="stage-button is-quiet is-small"
                        data-testid="relation-base"
                        :disabled="!canWrite || busyAction !== ''"
                        @click="resetRelationToBase(diff)"
                      >
                        恢复基底
                      </button>
                    </div>
                  </li>
                </ul>
              </section>

              <section aria-labelledby="adj-rel-list-title">
                <h3 id="adj-rel-list-title">当前拼装关系</h3>
                <p v-if="!relationDisplays.length" class="stage-hint">当前结果还没有关系。</p>
                <ol v-else class="adj-relation-list">
                  <li
                    v-for="(item, index) in relationDisplays"
                    :key="item.key"
                    class="adj-relation-row"
                    :data-relation-key="item.key"
                  >
                    <span class="adj-unit-index">{{ index + 1 }}</span>
                    <span class="adj-relation-expr">
                      <code>{{ item.expression }}</code>
                      <span class="stage-chip">{{ item.kindName }}</span>
                    </span>
                    <span v-if="item.normalized !== item.expression" class="stage-hint">
                      规范化：<code>{{ item.normalized }}</code>
                    </span>
                    <button
                      type="button"
                      class="stage-button is-quiet is-small"
                      :data-remove-relation="item.key"
                      :disabled="!canWrite || busyAction !== ''"
                      @click="requestDeleteRelation(item.key)"
                    >
                      删除
                    </button>
                  </li>
                </ol>
                <div v-if="pendingDeleteKey" class="adj-confirm" role="alert">
                  <p>
                    删除 <code>{{ relationExpressionFor(pendingDeleteKey) }}</code> 将同时删除
                    {{ deleteDependents.length }} 条引用它的关系：{{
                      deleteDependents.map((item) => relationExpressionFor(item.key)).join('、')
                    }}。确认后一并删除。
                  </p>
                  <div class="adj-choice-row">
                    <button
                      type="button"
                      class="stage-button is-primary is-small"
                      data-testid="confirm-manual-delete"
                      :disabled="busyAction !== ''"
                      @click="confirmDeleteRelation"
                    >
                      确认一并删除
                    </button>
                    <button
                      type="button"
                      class="stage-button is-secondary is-small"
                      data-testid="cancel-manual-delete"
                      @click="cancelDeleteRelation"
                    >
                      取消
                    </button>
                  </div>
                </div>
              </section>

              <section aria-labelledby="adj-rel-add-title">
                <h3 id="adj-rel-add-title">新增 / 调整关系</h3>
                <p class="stage-hint">
                  点击统一要素或当前已建关系加入操作数；顺序即 S/A/M 的方向，J/I 无方向且至少两个操作数。嵌套关系只能引用已建立的关系。
                </p>
                <div class="adj-builder">
                  <div class="adj-builder-kinds" role="group" aria-label="关系类型">
                    <button
                      v-for="kind in RELATION_TYPES"
                      :key="kind.code"
                      type="button"
                      class="stage-button is-secondary is-small"
                      :class="{ 'is-selected': builderKind === kind.code }"
                      :aria-pressed="builderKind === kind.code"
                      data-testid="builder-kind"
                      :data-kind="kind.code"
                      :disabled="!canWrite || busyAction !== ''"
                      @click="builderKind = kind.code"
                    >
                      {{ kind.code }} {{ kind.name }}
                    </button>
                  </div>
                  <p class="stage-hint">{{ relationRuleHint(builderKind) }}</p>
                  <div class="adj-builder-operands" role="group" aria-label="可选操作数">
                    <button
                      v-for="element in universe"
                      :key="`el-${element.key}`"
                      type="button"
                      class="adj-operand-button"
                      :class="{ 'is-selected': isOperandSelected({ kind: 'element', key: element.key }) }"
                      :aria-pressed="isOperandSelected({ kind: 'element', key: element.key })"
                      data-testid="builder-element"
                      :data-operand-key="element.key"
                      :disabled="!canWrite || busyAction !== ''"
                      @click="toggleOperand({ kind: 'element', key: element.key })"
                    >
                      P{{ element.seq }}
                    </button>
                    <button
                      v-for="relation in draftState.relations"
                      :key="`rel-${relation.key}`"
                      type="button"
                      class="adj-operand-button"
                      :class="{ 'is-selected': isOperandSelected({ kind: 'relation', key: relation.key }) }"
                      :aria-pressed="isOperandSelected({ kind: 'relation', key: relation.key })"
                      data-testid="builder-relation"
                      :data-operand-key="relation.key"
                      :disabled="!canWrite || busyAction !== ''"
                      @click="toggleOperand({ kind: 'relation', key: relation.key })"
                    >
                      <code>{{ relationExpressionFor(relation.key) }}</code>
                    </button>
                  </div>
                  <div class="adj-basket" aria-label="操作数篮">
                    <strong>操作数篮（{{ builderOperands.length }}）：</strong>
                    <span v-if="!builderOperands.length" class="stage-hint">尚未选择操作数。</span>
                    <span
                      v-for="(operand, index) in builderOperands"
                      :key="`${operand.kind}:${operand.key}`"
                      class="adj-basket-item"
                    >
                      {{ index + 1 }}. {{ builderOperandLabel(operand) }}
                      <button
                        type="button"
                        class="adj-basket-remove"
                        :aria-label="`移除操作数 ${builderOperandLabel(operand)}`"
                        data-testid="basket-remove"
                        :disabled="!canWrite || busyAction !== ''"
                        @click="removeOperandAt(index)"
                      >
                        ×
                      </button>
                    </span>
                  </div>
                  <p v-if="builderError" class="stage-alert is-warning" role="alert">{{ builderError }}</p>
                  <div class="adj-choice-row">
                    <button
                      type="button"
                      class="stage-button is-primary is-small"
                      data-testid="add-manual-relation"
                      :disabled="!canWrite || busyAction !== ''"
                      @click="addManualRelation"
                    >
                      建立关系
                    </button>
                    <button
                      type="button"
                      class="stage-button is-secondary is-small"
                      data-testid="clear-basket"
                      :disabled="!builderOperands.length || busyAction !== ''"
                      @click="clearBasket"
                    >
                      清空操作数篮
                    </button>
                  </div>
                </div>
              </section>

              <section aria-labelledby="adj-rel-diagram-title">
                <h3 id="adj-rel-diagram-title">论证图示</h3>
                <p class="stage-hint">图示由要素、关系与布局派生，随拼装结果更新；拖拽节点只调整布局，不修改关系。</p>
                <ArgumentDiagram
                  :elements="diagramElements"
                  :relations="draftState.relations"
                  :layout="diagramLayout"
                  :readonly="!canWrite"
                  :height="380"
                  aria-label="当前拼装关系图示"
                  @update:layout="onDiagramLayoutUpdate"
                />
              </section>
            </div>

            <section class="adj-validation" aria-labelledby="adj-validation-title">
              <h3 id="adj-validation-title">拼装结果校验</h3>
              <p v-if="validation.valid" class="stage-alert is-success" role="status">
                拼装结果通过当前阶段完整校验，可保存草稿或确认采纳。
              </p>
              <template v-else>
                <p class="stage-alert is-warning" role="alert">
                  拼装结果还有 {{ validation.issues.length }} 项需要处理，暂不可确认：
                </p>
                <ul class="adj-issue-list">
                  <li v-for="(issue, index) in validation.issues" :key="index">{{ issue }}</li>
                </ul>
              </template>
              <p v-if="thresholdBlocked" class="stage-alert is-warning" role="alert">
                切割阶段参与比较的最低两两一致率必须严格超过 80%，当前未达标：可继续拼装修改或选择全部打回。
              </p>
            </section>
          </section>

          <section class="adj-card adj-actions-card" aria-labelledby="adj-actions-title">
            <p class="stage-eyebrow">ACTIONS</p>
            <h2 id="adj-actions-title">裁定操作</h2>
            <p v-if="confirmBlockedReason && canWrite" class="stage-hint">
              确认暂不可用：{{ confirmBlockedReason }}
            </p>
            <div class="adj-action-row">
              <button
                type="button"
                class="stage-button is-secondary"
                data-testid="save-adjudication-draft"
                :disabled="!canWrite || busyAction !== '' || !dirty"
                @click="persistDraft()"
              >
                {{ busyAction === 'save' ? '正在保存…' : '保存草稿' }}
              </button>
              <button
                type="button"
                class="stage-button is-primary"
                data-testid="confirm-adjudication"
                :disabled="!canWrite || busyAction !== '' || Boolean(confirmBlockedReason)"
                :title="confirmBlockedReason || '确认采纳当前拼装结果并推进阶段'"
                @click="submitConfirm"
              >
                {{ busyAction === 'confirm' ? '正在确认…' : '确认采纳' }}
              </button>
              <button
                type="button"
                class="stage-button is-secondary"
                data-testid="open-reject"
                :disabled="!canWrite || busyAction !== '' || rejectOpen"
                @click="openReject"
              >
                全部打回…
              </button>
              <button
                type="button"
                class="stage-button is-secondary"
                data-testid="open-cancel"
                :disabled="!canWrite || busyAction !== '' || cancelOpen || transferOpen"
                @click="openCancel"
              >
                取消本次裁定…
              </button>
              <button
                v-if="canTransfer"
                type="button"
                class="stage-button is-secondary"
                data-testid="open-transfer"
                :disabled="!canWrite || busyAction !== '' || transferOpen || cancelOpen"
                @click="openTransfer"
              >
                移交专家…
              </button>
            </div>

            <div v-if="rejectOpen" class="adj-panel" role="region" aria-label="全部打回">
              <h3>全部打回</h3>
              <p class="stage-hint">
                打回后阶段回到标注中、提交解锁、本次裁定草稿作废；不添加批注也可以直接打回。批注可选，可针对整份结果、差异项、要素、关系或切割单元。
              </p>
              <div class="adj-reject-form">
                <label class="adj-field">
                  <span>批注目标类型</span>
                  <select v-model="rejectTargetType" data-testid="reject-target-type" :disabled="busyAction !== ''">
                    <option value="version">整份结果</option>
                    <option value="diffItem">差异项</option>
                    <option value="element">要素</option>
                    <option value="relation">关系</option>
                    <option value="unit">切割单元</option>
                  </select>
                </label>
                <label class="adj-field">
                  <span>批注目标</span>
                  <select
                    v-model="rejectTargetRef"
                    data-testid="reject-target-ref"
                    :disabled="busyAction !== '' || !commentTargetOptions.length"
                  >
                    <option v-if="!commentTargetOptions.length" value="">当前类型暂无可选目标</option>
                    <option v-for="option in commentTargetOptions" :key="option.value" :value="option.value">
                      {{ option.label }}
                    </option>
                  </select>
                </label>
                <label class="adj-field adj-field-wide">
                  <span>批注内容</span>
                  <textarea
                    v-model="rejectCommentText"
                    rows="2"
                    maxlength="2000"
                    data-testid="reject-comment-text"
                    :disabled="busyAction !== ''"
                    placeholder="说明需要修改的问题（可选）"
                  ></textarea>
                </label>
                <div class="adj-choice-row">
                  <button
                    type="button"
                    class="stage-button is-secondary is-small"
                    data-testid="add-reject-comment"
                    :disabled="busyAction !== ''"
                    @click="addRejectComment"
                  >
                    添加批注
                  </button>
                  <span class="stage-hint">已添加 {{ rejectComments.length }} 条批注</span>
                </div>
                <p v-if="rejectError" class="stage-alert is-warning" role="alert">{{ rejectError }}</p>
                <ul v-if="rejectComments.length" class="adj-reject-list">
                  <li v-for="(comment, index) in rejectComments" :key="index">
                    <span class="stage-chip">{{ commentTypeLabel(comment.targetType) }}</span>
                    <code>{{ comment.targetRef }}</code>
                    <span>{{ comment.text }}</span>
                    <button
                      type="button"
                      class="stage-button is-quiet is-small"
                      :disabled="busyAction !== ''"
                      @click="removeRejectComment(index)"
                    >
                      移除
                    </button>
                  </li>
                </ul>
                <div class="adj-choice-row">
                  <button
                    type="button"
                    class="stage-button is-primary is-small"
                    data-testid="confirm-reject"
                    :disabled="busyAction !== '' || Boolean(rejectCommentText.trim())"
                    @click="submitReject"
                  >
                    {{ busyAction === 'reject' ? '正在打回…' : '确认全部打回' }}
                  </button>
                  <button
                    type="button"
                    class="stage-button is-secondary is-small"
                    data-testid="cancel-reject"
                    :disabled="busyAction !== ''"
                    @click="cancelReject"
                  >
                    取消打回
                  </button>
                </div>
                <p v-if="rejectCommentText.trim()" class="stage-hint">
                  还有未添加的批注内容：请先点击“添加批注”再确认打回，或清空输入框。
                </p>
              </div>
            </div>

            <div v-if="cancelOpen" class="adj-panel" role="alertdialog" aria-label="取消本次裁定">
              <h3>取消本次裁定</h3>
              <p>
                取消后阶段回到标注中、提交解锁、本次裁定草稿作废；取消不等同于打回，不产生批注。取消后需要重新开始裁定才能再次锁定。
              </p>
              <div class="adj-choice-row">
                <button
                  type="button"
                  class="stage-button is-primary is-small"
                  data-testid="confirm-cancel"
                  :disabled="busyAction !== ''"
                  @click="submitCancel"
                >
                  {{ busyAction === 'cancel' ? '正在取消…' : '确认取消裁定' }}
                </button>
                <button
                  type="button"
                  class="stage-button is-secondary is-small"
                  data-testid="cancel-cancel"
                  :disabled="busyAction !== ''"
                  @click="cancelOpen = false"
                >
                  保留裁定
                </button>
              </div>
            </div>

            <div
              v-if="transferOpen && canTransfer"
              class="adj-panel"
              role="region"
              aria-label="移交专家"
            >
              <h3>移交专家</h3>
              <p>
                移交后专家获得本阶段裁定权，可执行保存、确认、打回、取消；原裁定者不再能操作该阶段，专家不能再次移交。本阶段结束（专家确认或打回）后恢复原任务流程。
              </p>
              <div class="adj-start-row">
                <label class="adj-field">
                  <span>任务配置的专家</span>
                  <select v-model="transferExpertId" data-testid="transfer-expert" :disabled="busyAction !== ''">
                    <option v-for="expert in detail.experts" :key="expert.id" :value="expert.id">
                      {{ expert.name }}
                    </option>
                  </select>
                </label>
                <button
                  type="button"
                  class="stage-button is-primary is-small"
                  data-testid="confirm-transfer"
                  :disabled="busyAction !== '' || !transferExpertId"
                  @click="submitTransfer"
                >
                  {{ busyAction === 'transfer' ? '正在移交…' : '确认移交' }}
                </button>
                <button
                  type="button"
                  class="stage-button is-secondary is-small"
                  data-testid="cancel-transfer"
                  :disabled="busyAction !== ''"
                  @click="transferOpen = false"
                >
                  返回
                </button>
              </div>
            </div>

            <p class="stage-hint">
              保存草稿不会改变标注提交或阶段状态；确认采纳后不可再编辑、取消或打回，来源映射由服务端在确认时推导并持久化。
            </p>
          </section>
        </template>

        <!-- 已确认：冻结结果与来源映射 -->
        <template v-if="finalPreview">
          <section class="adj-card" aria-labelledby="adj-final-title">
            <p class="stage-eyebrow">FINAL ADJUDICATION</p>
            <h2 id="adj-final-title">最终裁定结果</h2>
            <p class="stage-hint">
              确认时间：{{ detail.confirmedAt ? formatDateTime(detail.confirmedAt) : '—' }} · 最终对象：
              切割 {{ finalPreview.cuttingUnits.length }} · 要素 {{ finalPreview.elements.length }} · 关系
              {{ finalPreview.relations.length }}
            </p>
            <section v-if="finalCuttingRows.length" aria-label="最终切割单元">
              <h3>统一切割单元</h3>
              <div class="stage-table-wrap">
                <table class="stage-table">
                  <thead>
                    <tr>
                      <th scope="col">序号</th>
                      <th scope="col">原文</th>
                      <th scope="col">来源</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in finalCuttingRows" :key="row.key">
                      <td>P{{ row.seq }}</td>
                      <td>{{ row.text }}</td>
                      <td>{{ row.source }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
            <section v-if="finalElementRows.length" aria-label="最终统一要素">
              <h3>统一要素</h3>
              <div class="stage-table-wrap">
                <table class="stage-table">
                  <thead>
                    <tr>
                      <th scope="col">序号</th>
                      <th scope="col">原文</th>
                      <th scope="col">标签</th>
                      <th scope="col">来源</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in finalElementRows" :key="row.key">
                      <td>P{{ row.seq }}</td>
                      <td>{{ row.text }}</td>
                      <td>{{ row.label }}</td>
                      <td>{{ row.source }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
            <section aria-label="最终关系">
              <h3>关系与嵌套表达式</h3>
              <p v-if="!finalRelationRows.length" class="stage-hint">最终裁定没有关系。</p>
              <ul v-else class="adj-relation-list">
                <li v-for="row in finalRelationRows" :key="row.key" class="adj-relation-row">
                  <code>{{ row.original }}</code>
                  <span v-if="row.normalized && row.normalized !== row.original" class="stage-hint">
                    规范化：<code>{{ row.normalized }}</code>
                  </span>
                  <span class="adj-relation-source">{{ row.source }}</span>
                </li>
              </ul>
            </section>
            <ArgumentDiagram
              v-if="finalPreview.elements.length"
              :elements="finalDiagramElements"
              :relations="finalPreview.relations"
              :layout="finalDiagramLayout"
              readonly
              :height="380"
              aria-label="最终裁定关系图示"
            />
          </section>

          <section
            v-if="detail.sourceMappings.length"
            class="adj-card"
            aria-labelledby="adj-source-title"
            data-testid="source-mappings"
          >
            <p class="stage-eyebrow">SOURCE MAPPING</p>
            <h2 id="adj-source-title">来源映射（{{ detail.sourceMappings.length }} 项）</h2>
            <p class="stage-hint">来源类型由服务端在确认时推导：继承、来源版本、裁定者编辑。</p>
            <div class="stage-table-wrap">
              <table class="stage-table">
                <thead>
                  <tr>
                    <th scope="col">对象</th>
                    <th scope="col">来源类型</th>
                    <th scope="col">来源版本</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="mapping in detail.sourceMappings" :key="mapping.objectRef">
                    <td><code>{{ mapping.objectRef }}</code></td>
                    <td>{{ sourceTypeLabel(mapping.sourceType) }}</td>
                    <td><code>{{ mapping.sourceVersionId ?? '—' }}</code></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </template>

        <section v-if="comments.length" class="adj-card" aria-labelledby="adj-comments-title">
          <h2 id="adj-comments-title">本记录的历史批注</h2>
          <ul class="adj-comment-list">
            <li v-for="comment in comments" :key="comment.id">
              <div class="adj-comment-head">
                <span class="stage-chip">{{ commentTypeLabel(comment.targetType) }}</span>
                <code>{{ comment.targetRef }}</code>
                <span class="stage-hint">{{ comment.authorName }} · {{ formatDateTime(comment.createdAt) }}</span>
              </div>
              <p>{{ comment.text }}</p>
            </li>
          </ul>
        </section>
      </template>
    </template>
  </section>
</template>

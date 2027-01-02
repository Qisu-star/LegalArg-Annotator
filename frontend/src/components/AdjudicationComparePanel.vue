<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  elementTagLabel,
  normalizedRelationExpressions,
  relationExpressions,
  sortElementsBySeq,
  type AnnotationRelation,
} from '@/domain/annotation'
import {
  submissionElements,
  submissionRelations,
  submissionUnits,
  type AdjudicationCuttingBoundaryDiff,
  type AdjudicationDocument,
  type AdjudicationElementDiff,
  type AdjudicationRelationDiff,
  type AdjudicationStage,
  type AdjudicationSubmission,
} from '@/domain/adjudication'

const props = withDefaults(
  defineProps<{
    stage: AdjudicationStage
    document: AdjudicationDocument
    submissions: ReadonlyArray<AdjudicationSubmission>
    cuttingDiffs?: ReadonlyArray<AdjudicationCuttingBoundaryDiff>
    elementDiffs?: ReadonlyArray<AdjudicationElementDiff>
    relationDiffs?: ReadonlyArray<AdjudicationRelationDiff>
    universe?: ReadonlyArray<{ key: string; seq: number; start?: number; end?: number }>
    baseVersionId?: string | null
    initialLeft?: string
    initialRight?: string
  }>(),
  {
    cuttingDiffs: () => [],
    elementDiffs: () => [],
    relationDiffs: () => [],
    universe: () => [],
    baseVersionId: null,
    initialLeft: '',
    initialRight: '',
  },
)

const leftId = ref('')
const rightId = ref('')

function defaultIds(): { left: string; right: string } {
  const ids = props.submissions.map((submission) => submission.versionId)
  if (!ids.length) return { left: '', right: '' }
  const left =
    (props.initialLeft && ids.includes(props.initialLeft) ? props.initialLeft : '') ||
    (props.baseVersionId && ids.includes(props.baseVersionId) ? props.baseVersionId : '') ||
    ids[0]
  const right =
    (props.initialRight && ids.includes(props.initialRight) ? props.initialRight : '') ||
    ids.find((id) => id !== left) ||
    left
  return { left, right }
}

function syncSelection() {
  const next = defaultIds()
  leftId.value = next.left
  rightId.value = next.right
}

watch(
  () => [props.submissions, props.initialLeft, props.initialRight, props.baseVersionId],
  syncSelection,
  { immediate: true },
)

const sortedSubmissions = computed(() =>
  [...props.submissions].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)),
)
const left = computed(
  () => props.submissions.find((submission) => submission.versionId === leftId.value) ?? null,
)
const right = computed(
  () => props.submissions.find((submission) => submission.versionId === rightId.value) ?? null,
)
const singleSubmission = computed(() => props.submissions.length <= 1)

function authorName(versionId: string): string {
  return props.submissions.find((submission) => submission.versionId === versionId)?.authorName ?? versionId
}

function authorNames(versionIds: ReadonlyArray<string> | null | undefined): string {
  if (!versionIds || versionIds.length === 0) return '—'
  return versionIds.map(authorName).join('、')
}

function formatDateTime(value: string): string {
  return value.replace('T', ' ').slice(0, 16)
}

function excerpt(start: number, end: number, max = 64): string {
  const text = props.document.fullText.slice(start, end)
  return text.length > max ? `${text.slice(0, max)}…` : text
}

function versionLabel(submission: AdjudicationSubmission): string {
  return `${submission.authorName} · ${formatDateTime(submission.submittedAt)}${
    submission.versionId === props.baseVersionId ? ' · 基底' : ''
  }`
}

const exprElements = computed(() => {
  if (props.universe.length) return sortElementsBySeq(props.universe)
  const keys: string[] = []
  for (const submission of props.submissions) {
    for (const relation of submissionRelations(submission)) {
      for (const operand of relation.operands) {
        if (operand.kind === 'element' && !keys.includes(operand.key)) keys.push(operand.key)
      }
    }
  }
  return keys.map((key, index) => ({ key, seq: index + 1 }))
})

const cuttingDiffPositions = computed(() => new Set(props.cuttingDiffs.map((diff) => diff.position)))
const leftUnits = computed(() => submissionUnits(left.value))
const rightUnits = computed(() => submissionUnits(right.value))

function unitTouchesDiff(start: number, end: number): boolean {
  return cuttingDiffPositions.value.has(start) || cuttingDiffPositions.value.has(end)
}

const elementRows = computed(() => {
  let baseList = sortElementsBySeq(props.universe)
  if (!baseList.length) {
    const first = props.submissions.find((submission) => submissionElements(submission).length > 0)
    baseList = submissionElements(first ?? null).map((element, index) => ({
      key: element.key,
      seq: index + 1,
    }))
  }
  const leftMap = new Map(submissionElements(left.value).map((element) => [element.key, element]))
  const rightMap = new Map(submissionElements(right.value).map((element) => [element.key, element]))
  const diffKeys = new Set(props.elementDiffs.map((diff) => diff.key))
  return baseList.map(({ key, seq }) => {
    const leftAssignment = leftMap.get(key)
    const rightAssignment = rightMap.get(key)
    const leftLabel = leftAssignment
      ? elementTagLabel(leftAssignment.primaryTag, leftAssignment.subType)
      : '—'
    const rightLabel = rightAssignment
      ? elementTagLabel(rightAssignment.primaryTag, rightAssignment.subType)
      : '—'
    const element = props.universe.find((item) => item.key === key)
    const text =
      element && typeof element.start === 'number' && typeof element.end === 'number'
        ? excerpt(element.start, element.end, 40)
        : ''
    return {
      key,
      seq,
      text,
      leftLabel,
      rightLabel,
      differs: diffKeys.has(key) || leftLabel !== rightLabel,
    }
  })
})

interface RelationRow {
  normalized: string
  leftOriginal: string
  rightOriginal: string
  differs: boolean
}

const relationRows = computed<RelationRow[]>(() => {
  const elements = exprElements.value
  const leftRelations: AnnotationRelation[] = submissionRelations(left.value)
  const rightRelations: AnnotationRelation[] = submissionRelations(right.value)
  const leftNorm = normalizedRelationExpressions(leftRelations, elements)
  const leftOrig = relationExpressions(leftRelations, elements)
  const rightNorm = normalizedRelationExpressions(rightRelations, elements)
  const rightOrig = relationExpressions(rightRelations, elements)
  const byNormalizedLeft = new Map<string, { original: string; normalized: string }>()
  for (const relation of leftRelations) {
    byNormalizedLeft.set(leftNorm.get(relation.key) ?? '', {
      original: leftOrig.get(relation.key) ?? '',
      normalized: leftNorm.get(relation.key) ?? '',
    })
  }
  const byNormalizedRight = new Map<string, { original: string; normalized: string }>()
  for (const relation of rightRelations) {
    byNormalizedRight.set(rightNorm.get(relation.key) ?? '', {
      original: rightOrig.get(relation.key) ?? '',
      normalized: rightNorm.get(relation.key) ?? '',
    })
  }
  const order: string[] = []
  const push = (key: string) => {
    if (key && !order.includes(key)) order.push(key)
  }
  for (const diff of props.relationDiffs) push(diff.normalizedExpression)
  for (const relation of leftRelations) push(leftNorm.get(relation.key) ?? '')
  for (const relation of rightRelations) push(rightNorm.get(relation.key) ?? '')
  const diffExpressions = new Set(props.relationDiffs.map((diff) => diff.normalizedExpression))
  return order.map((normalized) => {
    const leftEntry = byNormalizedLeft.get(normalized)
    const rightEntry = byNormalizedRight.get(normalized)
    return {
      normalized,
      leftOriginal: leftEntry?.original ?? '—',
      rightOriginal: rightEntry?.original ?? '—',
      differs: Boolean(leftEntry) !== Boolean(rightEntry) || diffExpressions.has(normalized),
    }
  })
})
</script>

<template>
  <section class="adj-compare" aria-labelledby="adj-compare-title" data-testid="compare-panel">
    <header class="adj-compare-head">
      <div>
        <p class="stage-eyebrow">VERSION COMPARISON</p>
        <h2 id="adj-compare-title">版本对比</h2>
        <p class="stage-hint">选择两份提交并排查看差异高亮；差异比对使用规范化表达式，界面保留录入顺序。</p>
      </div>
      <div class="adj-compare-selects">
        <label class="adj-compare-field">
          <span>左侧版本</span>
          <select v-model="leftId" data-testid="compare-left" :disabled="sortedSubmissions.length === 0">
            <option v-for="item in sortedSubmissions" :key="item.versionId" :value="item.versionId">
              {{ versionLabel(item) }}
            </option>
          </select>
        </label>
        <label class="adj-compare-field">
          <span>右侧版本</span>
          <select v-model="rightId" data-testid="compare-right" :disabled="sortedSubmissions.length === 0">
            <option v-for="item in sortedSubmissions" :key="item.versionId" :value="item.versionId">
              {{ versionLabel(item) }}
            </option>
          </select>
        </label>
      </div>
    </header>

    <p v-if="singleSubmission" class="stage-hint adj-compare-single">
      当前仅有一份提交，不存在两两对比；仍可开始裁定、整份采纳或打回。
    </p>
    <p v-if="!left || !right" class="stage-hint">暂无可对比的提交版本。</p>

    <template v-else>
      <div v-if="stage === 'cutting'" class="adj-compare-columns">
        <article class="adj-compare-column" aria-label="左侧切割版本">
          <h3>{{ left.authorName }}<small v-if="left.versionId === baseVersionId">基底</small></h3>
          <p class="stage-hint">{{ formatDateTime(left.submittedAt) }} · {{ leftUnits.length }} 个切割单元</p>
          <ol class="adj-compare-units">
            <li
              v-for="(unit, index) in leftUnits"
              :key="`${unit.start}-${unit.end}`"
              :class="{ 'is-diff': unitTouchesDiff(unit.start, unit.end) }"
            >
              <span class="adj-unit-meta">{{ index + 1 }} · {{ unit.start }}–{{ unit.end }}</span>
              <span class="adj-unit-text">{{ excerpt(unit.start, unit.end) }}</span>
            </li>
          </ol>
        </article>
        <article class="adj-compare-column" aria-label="右侧切割版本">
          <h3>{{ right.authorName }}<small v-if="right.versionId === baseVersionId">基底</small></h3>
          <p class="stage-hint">{{ formatDateTime(right.submittedAt) }} · {{ rightUnits.length }} 个切割单元</p>
          <ol class="adj-compare-units">
            <li
              v-for="(unit, index) in rightUnits"
              :key="`${unit.start}-${unit.end}`"
              :class="{ 'is-diff': unitTouchesDiff(unit.start, unit.end) }"
            >
              <span class="adj-unit-meta">{{ index + 1 }} · {{ unit.start }}–{{ unit.end }}</span>
              <span class="adj-unit-text">{{ excerpt(unit.start, unit.end) }}</span>
            </li>
          </ol>
        </article>
      </div>

      <div v-else-if="stage === 'element'" class="stage-table-wrap">
        <table class="stage-table adj-compare-table">
          <thead>
            <tr>
              <th scope="col">要素</th>
              <th scope="col">左侧：{{ left.authorName }}</th>
              <th scope="col">右侧：{{ right.authorName }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in elementRows"
              :key="row.key"
              :class="{ 'is-diff': row.differs }"
              :data-element-key="row.key"
            >
              <th scope="row">
                <span>P{{ row.seq }}</span>
                <span v-if="row.text" class="adj-unit-text"> {{ row.text }}</span>
              </th>
              <td>{{ row.leftLabel }}</td>
              <td>{{ row.rightLabel }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-else class="stage-table-wrap">
        <table class="stage-table adj-compare-table">
          <thead>
            <tr>
              <th scope="col">规范化表达式</th>
              <th scope="col">左侧：{{ left.authorName }}</th>
              <th scope="col">右侧：{{ right.authorName }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in relationRows" :key="row.normalized" :class="{ 'is-diff': row.differs }">
              <th scope="row"><code>{{ row.normalized }}</code></th>
              <td><code>{{ row.leftOriginal }}</code></td>
              <td><code>{{ row.rightOriginal }}</code></td>
            </tr>
          </tbody>
        </table>
        <p v-if="!relationRows.length" class="stage-hint">两份版本均没有关系。</p>
      </div>

      <section class="adj-diff-summary" aria-labelledby="adj-diff-title">
        <h3 id="adj-diff-title">自动识别的差异项</h3>
        <p v-if="stage === 'cutting'">
          <template v-if="cuttingDiffs.length">
            <span v-for="diff in cuttingDiffs" :key="diff.id" class="adj-diff-chip">
              边界位置 {{ diff.position }}：包含 {{ authorNames(diff.versionIdsWith) }}；不含
              {{ authorNames(diff.versionIdsWithout) }}
            </span>
          </template>
          <span v-else class="stage-hint">所有提交的切割边界一致，没有差异项。</span>
        </p>
        <p v-else-if="stage === 'element'">
          <template v-if="elementDiffs.length">
            <span v-for="diff in elementDiffs" :key="diff.id" class="adj-diff-chip">
              P{{ diff.seq }}：
              <template v-for="(option, index) in diff.options" :key="index">
                {{ elementTagLabel(option.primaryTag, option.subType) }}（{{ authorNames(option.versionIds) }}）
                <template v-if="index < diff.options.length - 1"> / </template>
              </template>
            </span>
          </template>
          <span v-else class="stage-hint">所有提交的要素标签一致，没有差异项。</span>
        </p>
        <p v-else>
          <template v-if="relationDiffs.length">
            <span v-for="diff in relationDiffs" :key="diff.id" class="adj-diff-chip">
              <code>{{ diff.normalizedExpression }}</code>：{{ authorNames(diff.versionIds) }}
            </span>
          </template>
          <span v-else class="stage-hint">所有提交的关系一致，没有差异项。</span>
        </p>
      </section>
    </template>
  </section>
</template>

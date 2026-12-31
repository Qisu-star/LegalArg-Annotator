<script setup lang="ts">
import { computed } from 'vue'
import {
  buildNormalizedRelationExpressions,
  buildRelationExpressions,
  elementTagText,
  elementText,
  formatPercent,
  type HomeworkResult,
  type TeachingElement,
  type TeachingRelation,
} from '@/domain/teaching'

const props = defineProps<{
  result: HomeworkResult
  fullText: string
}>()

type ElementDiffKind = 'match' | 'changed' | 'missing' | 'extra'
type RelationDiffKind = 'match' | 'missing' | 'extra'

function elementSignature(element: TeachingElement): string {
  return `${element.start}|${element.end}|${element.primaryTag}|${element.subType ?? ''}`
}

function sameRange(left: TeachingElement, right: TeachingElement): boolean {
  return left.start === right.start && left.end === right.end
}

const referenceElementKinds = computed<ElementDiffKind[]>(() => {
  const studentElements = props.result.studentAnswer.elements
  return props.result.referenceAnswer.elements.map((reference) => {
    const same = studentElements.find((student) => sameRange(reference, student))
    if (!same) return 'missing'
    return elementSignature(same) === elementSignature(reference) ? 'match' : 'changed'
  })
})

const studentElementKinds = computed<ElementDiffKind[]>(() => {
  const referenceElements = props.result.referenceAnswer.elements
  return props.result.studentAnswer.elements.map((student) => {
    const same = referenceElements.find((reference) => sameRange(reference, student))
    if (!same) return 'extra'
    return elementSignature(same) === elementSignature(student) ? 'match' : 'changed'
  })
})

const referenceExpressions = computed(() =>
  buildRelationExpressions(props.result.referenceAnswer.relations, props.result.referenceAnswer.elements),
)
const studentExpressions = computed(() =>
  buildRelationExpressions(props.result.studentAnswer.relations, props.result.studentAnswer.elements),
)
const referenceNormalized = computed(() =>
  buildNormalizedRelationExpressions(
    props.result.referenceAnswer.relations,
    props.result.referenceAnswer.elements,
  ),
)
const studentNormalized = computed(() =>
  buildNormalizedRelationExpressions(
    props.result.studentAnswer.relations,
    props.result.studentAnswer.elements,
  ),
)
const referenceNormalizedSet = computed(() => new Set(referenceNormalized.value.values()))
const studentNormalizedSet = computed(() => new Set(studentNormalized.value.values()))

function referenceRelationKind(relation: TeachingRelation): RelationDiffKind {
  const expression = referenceNormalized.value.get(relation.key)
  return expression && studentNormalizedSet.value.has(expression) ? 'match' : 'missing'
}

function studentRelationKind(relation: TeachingRelation): RelationDiffKind {
  const expression = studentNormalized.value.get(relation.key)
  return expression && referenceNormalizedSet.value.has(expression) ? 'match' : 'extra'
}

const elementDiffCount = computed(
  () =>
    referenceElementKinds.value.filter((kind) => kind !== 'match').length +
    studentElementKinds.value.filter((kind) => kind === 'extra').length,
)
const relationDiffCount = computed(
  () =>
    props.result.referenceAnswer.relations.filter((relation) => referenceRelationKind(relation) !== 'match').length +
    props.result.studentAnswer.relations.filter((relation) => studentRelationKind(relation) !== 'match').length,
)

function diffLabel(kind: string): string {
  switch (kind) {
    case 'missing':
      return '缺失'
    case 'extra':
      return '多出'
    case 'changed':
      return '标签不同'
    default:
      return '一致'
  }
}
</script>

<template>
  <div class="teaching-result">
    <div class="teaching-result-score" role="status">
      <div>
        <p class="stage-eyebrow">YOUR SCORE</p>
        <p class="teaching-result-percent">{{ formatPercent(result.score) }}</p>
      </div>
      <div class="teaching-result-summary">
        <p><strong>本次正确率</strong></p>
        <p>
          要素差异 {{ elementDiffCount }} 处，关系差异 {{ relationDiffCount }} 处。提交后作答与结果不可修改。
        </p>
      </div>
    </div>

    <div class="teaching-diff-legend" aria-label="差异图例">
      <span class="teaching-diff-chip is-missing">缺失</span>
      <span class="teaching-diff-chip is-extra">多出</span>
      <span class="teaching-diff-chip is-changed">标签不同</span>
      <span class="stage-hint">差异高亮仅用于对照，完整判分以服务端结果为准。</span>
    </div>

    <div class="teaching-compare-grid">
      <section class="teaching-compare-pane" aria-labelledby="compare-reference-title">
        <header>
          <p class="stage-eyebrow">REFERENCE</p>
          <h3 id="compare-reference-title">参考答案</h3>
        </header>
        <div class="teaching-compare-block">
          <p class="teaching-tag-caption">要素</p>
          <p v-if="!result.referenceAnswer.elements.length" class="stage-hint">无要素</p>
          <ol v-else class="teaching-answer-list">
            <li
              v-for="(element, index) in result.referenceAnswer.elements"
              :key="element.key"
              class="teaching-answer-item"
              :class="`is-${referenceElementKinds[index]}`"
              :data-diff="referenceElementKinds[index]"
            >
              <span class="teaching-answer-number">P{{ index + 1 }}</span>
              <div>
                <p class="teaching-answer-text">{{ elementText(element, fullText) }}</p>
                <p class="teaching-answer-meta">{{ elementTagText(element) }}</p>
              </div>
              <span class="teaching-diff-chip" :class="`is-${referenceElementKinds[index]}`">
                {{ diffLabel(referenceElementKinds[index]) }}
              </span>
            </li>
          </ol>

          <template v-if="result.type === 'relation'">
            <p class="teaching-tag-caption">关系</p>
            <p v-if="!result.referenceAnswer.relations.length" class="stage-hint">无关系</p>
            <ol v-else class="teaching-answer-list">
              <li
                v-for="(relation, index) in result.referenceAnswer.relations"
                :key="relation.key"
                class="teaching-answer-item"
                :class="`is-${referenceRelationKind(relation)}`"
                :data-diff="referenceRelationKind(relation)"
              >
                <span class="teaching-answer-number">R{{ index + 1 }}</span>
                <div>
                  <p class="teaching-answer-text teaching-expression">
                    {{ referenceExpressions.get(relation.key) }}
                  </p>
                </div>
                <span class="teaching-diff-chip" :class="`is-${referenceRelationKind(relation)}`">
                  {{ diffLabel(referenceRelationKind(relation)) }}
                </span>
              </li>
            </ol>
          </template>
        </div>
      </section>

      <section class="teaching-compare-pane" aria-labelledby="compare-student-title">
        <header>
          <p class="stage-eyebrow">YOUR ANSWER</p>
          <h3 id="compare-student-title">我的作答</h3>
        </header>
        <div class="teaching-compare-block">
          <p class="teaching-tag-caption">要素</p>
          <p v-if="!result.studentAnswer.elements.length" class="stage-hint">无要素</p>
          <ol v-else class="teaching-answer-list">
            <li
              v-for="(element, index) in result.studentAnswer.elements"
              :key="element.key"
              class="teaching-answer-item"
              :class="`is-${studentElementKinds[index]}`"
              :data-diff="studentElementKinds[index]"
            >
              <span class="teaching-answer-number">P{{ index + 1 }}</span>
              <div>
                <p class="teaching-answer-text">{{ elementText(element, fullText) }}</p>
                <p class="teaching-answer-meta">{{ elementTagText(element) }}</p>
              </div>
              <span class="teaching-diff-chip" :class="`is-${studentElementKinds[index]}`">
                {{ diffLabel(studentElementKinds[index]) }}
              </span>
            </li>
          </ol>

          <template v-if="result.type === 'relation'">
            <p class="teaching-tag-caption">关系</p>
            <p v-if="!result.studentAnswer.relations.length" class="stage-hint">无关系</p>
            <ol v-else class="teaching-answer-list">
              <li
                v-for="(relation, index) in result.studentAnswer.relations"
                :key="relation.key"
                class="teaching-answer-item"
                :class="`is-${studentRelationKind(relation)}`"
                :data-diff="studentRelationKind(relation)"
              >
                <span class="teaching-answer-number">R{{ index + 1 }}</span>
                <div>
                  <p class="teaching-answer-text teaching-expression">
                    {{ studentExpressions.get(relation.key) }}
                  </p>
                </div>
                <span class="teaching-diff-chip" :class="`is-${studentRelationKind(relation)}`">
                  {{ diffLabel(studentRelationKind(relation)) }}
                </span>
              </li>
            </ol>
          </template>
        </div>
      </section>
    </div>
  </div>
</template>

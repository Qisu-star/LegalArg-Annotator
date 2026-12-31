<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  buildRelationExpressions,
  elementTagText,
  elementText,
  RELATION_RULES,
  RELATION_TYPES,
  relationTypeName,
  type RelationKind,
  type RelationOperand,
  type TeachingElement,
  type TeachingRelation,
} from '@/domain/teaching'

const props = withDefaults(
  defineProps<{
    elements: TeachingElement[]
    fullText: string
    modelValue: TeachingRelation[]
    readonly?: boolean
  }>(),
  { readonly: false },
)
const emit = defineEmits<{
  'update:modelValue': [value: TeachingRelation[]]
}>()

interface OperandChoice {
  id: string
  label: string
  expression: string
  operand: RelationOperand
}

const selectedKind = ref<RelationKind | ''>('')
const selectedOperandIds = ref<string[]>([])
const editorError = ref('')

const expressions = computed(() => buildRelationExpressions(props.modelValue, props.elements))

const operandChoices = computed<OperandChoice[]>(() => [
  ...props.elements.map((element, index) => ({
    id: `element:${element.key}`,
    label: `P${index + 1}`,
    expression: elementText(element, props.fullText),
    operand: { kind: 'element', key: element.key } as const,
  })),
  ...props.modelValue.map((relation, index) => ({
    id: `relation:${relation.key}`,
    label: `R${index + 1}`,
    expression: expressions.value.get(relation.key) ?? relation.key,
    operand: { kind: 'relation', key: relation.key } as const,
  })),
])

const selectedOperands = computed(() =>
  selectedOperandIds.value
    .map((id) => operandChoices.value.find((choice) => choice.id === id))
    .filter((choice): choice is OperandChoice => Boolean(choice)),
)

watch(
  () => props.modelValue,
  () => {
    const validIds = new Set(operandChoices.value.map((choice) => choice.id))
    selectedOperandIds.value = selectedOperandIds.value.filter((id) => validIds.has(id))
    editorError.value = ''
  },
)

function ruleText(kind: RelationKind | ''): string {
  if (!kind) return '先选关系类型，再按从左到右顺序选择操作数。'
  const rule = RELATION_RULES[kind]
  if (rule.exact) return `${kind} ${relationTypeName(kind)}：恰好 ${rule.exact} 个操作数，顺序有意义。`
  return `${kind} ${relationTypeName(kind)}：至少 ${rule.min} 个操作数，界面保留录入顺序。`
}

function toggleOperand(id: string) {
  if (props.readonly) return
  editorError.value = ''
  selectedOperandIds.value = selectedOperandIds.value.includes(id)
    ? selectedOperandIds.value.filter((item) => item !== id)
    : [...selectedOperandIds.value, id]
}

function clearOperands() {
  selectedOperandIds.value = []
  editorError.value = ''
}

function nextRelationKey(): string {
  let suffix = 1
  while (props.modelValue.some((relation) => relation.key === `rel-${suffix}`)) suffix += 1
  return `rel-${suffix}`
}

function addRelation() {
  if (props.readonly) return
  if (!selectedKind.value) {
    editorError.value = '请先选择关系类型。'
    return
  }
  const rule = RELATION_RULES[selectedKind.value]
  const count = selectedOperands.value.length
  if (rule.exact && count !== rule.exact) {
    editorError.value = `${selectedKind.value} ${relationTypeName(selectedKind.value)}需要恰好 ${rule.exact} 个操作数，当前选择了 ${count} 个。`
    return
  }
  if (rule.min && count < rule.min) {
    editorError.value = `${selectedKind.value} ${relationTypeName(selectedKind.value)}至少需要 ${rule.min} 个操作数，当前选择了 ${count} 个。`
    return
  }
  const relation: TeachingRelation = {
    key: nextRelationKey(),
    kind: selectedKind.value,
    operands: selectedOperands.value.map((choice) => ({ ...choice.operand })),
  }
  emit('update:modelValue', [...props.modelValue, relation])
  selectedKind.value = ''
  selectedOperandIds.value = []
  editorError.value = ''
}

function removeRelation(key: string) {
  if (props.readonly) return
  const referenced = props.modelValue.some((relation) =>
    relation.operands.some((operand) => operand.kind === 'relation' && operand.key === key),
  )
  if (referenced) {
    editorError.value = '该关系被其他关系引用，请先移除引用它的关系。'
    return
  }
  editorError.value = ''
  emit(
    'update:modelValue',
    props.modelValue.filter((relation) => relation.key !== key),
  )
}
</script>

<template>
  <div class="teaching-editor">
    <section class="teaching-editor-block" aria-labelledby="teaching-fixed-elements-title">
      <div class="teaching-editor-head">
        <div>
          <p class="stage-eyebrow">FIXED ELEMENTS</p>
          <h3 id="teaching-fixed-elements-title">可用要素（只读，{{ elements.length }}）</h3>
        </div>
        <span class="stage-hint">关系作业的要素集合与标签由教师指定，不能增删或改标签</span>
      </div>
      <p v-if="!elements.length" class="stage-hint">还没有可用要素。</p>
      <ol v-else class="teaching-answer-list">
        <li v-for="(element, index) in elements" :key="element.key" class="teaching-answer-item">
          <span class="teaching-answer-number">P{{ index + 1 }}</span>
          <div>
            <p class="teaching-answer-text">{{ elementText(element, fullText) }}</p>
            <p class="teaching-answer-meta">{{ elementTagText(element) }} · {{ element.start }}–{{ element.end }}</p>
          </div>
        </li>
      </ol>
    </section>

    <template v-if="!readonly">
      <section class="teaching-editor-block" aria-labelledby="teaching-build-relation-title">
        <div class="teaching-editor-head">
          <div>
            <p class="stage-eyebrow">BUILD RELATION</p>
            <h3 id="teaching-build-relation-title">建立关系</h3>
          </div>
        </div>

        <fieldset class="teaching-relation-kinds">
          <legend>关系类型</legend>
          <div class="teaching-relation-kind-list">
            <button
              v-for="item in RELATION_TYPES"
              :key="item.code"
              type="button"
              class="teaching-tag-button"
              :class="{ 'is-selected': selectedKind === item.code }"
              :aria-pressed="selectedKind === item.code"
              :data-relation-kind="item.code"
              @click="selectedKind = item.code; editorError = ''"
            >
              <strong>{{ item.code }}</strong>
              <span>{{ item.name }}</span>
            </button>
          </div>
          <p class="stage-hint">{{ ruleText(selectedKind) }}</p>
        </fieldset>

        <div class="teaching-operand-box">
          <p class="teaching-tag-caption">操作数（按点击顺序加入；再次点击移除）</p>
          <div class="teaching-operand-options">
            <button
              v-for="choice in operandChoices"
              :key="choice.id"
              type="button"
              class="teaching-operand-button"
              :class="{ 'is-selected': selectedOperandIds.includes(choice.id) }"
              :aria-pressed="selectedOperandIds.includes(choice.id)"
              :data-operand-id="choice.id"
              @click="toggleOperand(choice.id)"
            >
              <strong>{{ choice.label }}</strong>
              <span>{{ choice.expression }}</span>
            </button>
          </div>
          <div class="teaching-selection">
            <p>
              操作数篮（{{ selectedOperands.length }}）：
              <template v-if="selectedOperands.length">
                {{ selectedOperands.map((choice) => choice.label).join('、') }}
              </template>
              <template v-else>还没有操作数</template>
            </p>
            <button
              v-if="selectedOperands.length"
              type="button"
              class="stage-button is-quiet is-small"
              @click="clearOperands"
            >
              清空操作数
            </button>
          </div>
          <p v-if="editorError" class="stage-alert is-error" role="alert">{{ editorError }}</p>
          <div class="teaching-editor-actions">
            <button
              type="button"
              class="stage-button is-primary is-small"
              data-testid="add-relation"
              @click="addRelation"
            >
              添加关系
            </button>
            <span class="stage-hint">可以引用已建立的关系形成嵌套表达式；J/I 界面保留录入顺序。</span>
          </div>
        </div>
      </section>
    </template>

    <section class="teaching-editor-block" aria-labelledby="teaching-relations-title">
      <div class="teaching-editor-head">
        <div>
          <p class="stage-eyebrow">RELATION LIST</p>
          <h3 id="teaching-relations-title">关系列表（{{ modelValue.length }}）</h3>
        </div>
      </div>
      <p v-if="!modelValue.length" class="stage-hint">还没有关系。</p>
      <ol v-else class="teaching-answer-list" data-testid="relations-list">
        <li v-for="(relation, index) in modelValue" :key="relation.key" class="teaching-answer-item">
          <span class="teaching-answer-number">R{{ index + 1 }}</span>
          <div>
            <p class="teaching-answer-text teaching-expression">{{ expressions.get(relation.key) }}</p>
            <p class="teaching-answer-meta">{{ relation.kind }} {{ relationTypeName(relation.kind) }}</p>
          </div>
          <button
            v-if="!readonly"
            type="button"
            class="stage-button is-quiet is-small"
            data-testid="remove-relation"
            @click="removeRelation(relation.key)"
          >
            移除
          </button>
        </li>
      </ol>
    </section>
  </div>
</template>

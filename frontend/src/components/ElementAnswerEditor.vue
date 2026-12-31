<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import TeachingTagPicker from '@/components/TeachingTagPicker.vue'
import {
  elementTagText,
  elementText,
  requiresSubType,
  type TeachingElement,
  type TeachingSegment,
} from '@/domain/teaching'

const props = withDefaults(
  defineProps<{
    segments: TeachingSegment[]
    fullText: string
    modelValue: TeachingElement[]
    readonly?: boolean
  }>(),
  { readonly: false },
)
const emit = defineEmits<{
  'update:modelValue': [value: TeachingElement[]]
}>()

const startIndex = ref<number | null>(null)
const endIndex = ref<number | null>(null)
const selectedTag = ref<{ primaryTag: string; subType?: string }>({ primaryTag: '' })
const editorError = ref('')

const selectedBounds = computed(() => {
  if (startIndex.value === null) return null
  const low = Math.min(startIndex.value, endIndex.value ?? startIndex.value)
  const high = Math.max(startIndex.value, endIndex.value ?? startIndex.value)
  return { low, high }
})

const selectedSegments = computed(() => {
  if (!selectedBounds.value) return []
  return props.segments.slice(selectedBounds.value.low, selectedBounds.value.high + 1)
})

const selectedRange = computed(() => {
  if (!selectedSegments.value.length) return null
  return {
    start: selectedSegments.value[0].start,
    end: selectedSegments.value[selectedSegments.value.length - 1].end,
  }
})

const selectedText = computed(() => selectedSegments.value.map((segment) => segment.text).join(''))

watch(
  () => props.segments,
  () => {
    startIndex.value = null
    endIndex.value = null
    editorError.value = ''
  },
)

function isSelected(index: number): boolean {
  return Boolean(selectedBounds.value && index >= selectedBounds.value.low && index <= selectedBounds.value.high)
}

function isCoveredByElement(segment: TeachingSegment): boolean {
  return props.modelValue.some((element) => element.start < segment.end && element.end > segment.start)
}

function toggleSegment(index: number) {
  if (props.readonly) return
  editorError.value = ''
  if (startIndex.value === null) {
    startIndex.value = index
    endIndex.value = index
    return
  }
  if (startIndex.value === index && endIndex.value === index) {
    startIndex.value = null
    endIndex.value = null
    return
  }
  endIndex.value = index
}

function clearSelection() {
  startIndex.value = null
  endIndex.value = null
  editorError.value = ''
}

function nextElementKey(): string {
  const base = `el-${selectedRange.value!.start}-${selectedRange.value!.end}`
  let suffix = 1
  while (props.modelValue.some((element) => element.key === `${base}-${suffix}`)) suffix += 1
  return `${base}-${suffix}`
}

function addElement() {
  if (props.readonly || !selectedRange.value) return
  if (!selectedTag.value.primaryTag) {
    editorError.value = '请先选择一级标签。'
    return
  }
  if (requiresSubType(selectedTag.value.primaryTag) && !selectedTag.value.subType) {
    editorError.value = 'GM、SM 必须选择对应的二级子类型。'
    return
  }
  const overlaps = props.modelValue.some(
    (element) => selectedRange.value!.start < element.end && selectedRange.value!.end > element.start,
  )
  if (overlaps) {
    editorError.value = '所选范围与已有要素重叠，请重新选择预切片段。'
    return
  }
  const next: TeachingElement = {
    key: nextElementKey(),
    start: selectedRange.value.start,
    end: selectedRange.value.end,
    primaryTag: selectedTag.value.primaryTag,
    ...(selectedTag.value.subType ? { subType: selectedTag.value.subType } : {}),
  }
  emit(
    'update:modelValue',
    [...props.modelValue, next].sort((left, right) => left.start - right.start),
  )
  selectedTag.value = { primaryTag: '' }
  clearSelection()
}

function removeElement(key: string) {
  if (props.readonly) return
  emit(
    'update:modelValue',
    props.modelValue.filter((element) => element.key !== key),
  )
}
</script>

<template>
  <div class="teaching-editor">
    <section class="teaching-editor-block" aria-labelledby="teaching-segments-title">
      <div class="teaching-editor-head">
        <div>
          <p class="stage-eyebrow">PRECUT SEGMENTS</p>
          <h3 id="teaching-segments-title">原文与预切片段</h3>
        </div>
        <span class="stage-hint">点击首尾片段选择连续范围；片段边界已由教师/模板确定</span>
      </div>

      <div v-if="readonly" class="teaching-segment-list">
        <span
          v-for="segment in segments"
          :key="segment.key"
          class="teaching-segment is-static"
          :class="{ 'is-covered': isCoveredByElement(segment) }"
        >
          <small>{{ segment.index + 1 }}</small>{{ segment.text }}
        </span>
      </div>
      <div v-else class="teaching-segment-list" role="group" aria-label="选择连续预切片段">
        <button
          v-for="segment in segments"
          :key="segment.key"
          type="button"
          class="teaching-segment"
          :class="{
            'is-selected': isSelected(segment.index),
            'is-covered': isCoveredByElement(segment),
          }"
          :aria-pressed="isSelected(segment.index)"
          :data-segment-index="segment.index"
          data-testid="editor-segment"
          @click="toggleSegment(segment.index)"
        >
          <small>{{ segment.index + 1 }}</small>{{ segment.text }}
        </button>
      </div>

      <template v-if="!readonly">
        <div v-if="selectedRange" class="teaching-selection">
          <p>
            已选片段 {{ selectedBounds!.low + 1 }}–{{ selectedBounds!.high + 1 }}：
            <span>{{ selectedText }}</span>
          </p>
          <button type="button" class="stage-button is-quiet is-small" @click="clearSelection">
            清除选择
          </button>
        </div>
        <div v-if="selectedRange" class="teaching-editor-answer">
          <TeachingTagPicker v-model="selectedTag" />
          <p v-if="editorError" class="stage-alert is-error" role="alert">{{ editorError }}</p>
          <div class="teaching-editor-actions">
            <button
              type="button"
              class="stage-button is-primary is-small"
              data-testid="add-element"
              @click="addElement"
            >
              添加为要素
            </button>
            <span class="stage-hint">一个要素可覆盖多个连续片段；不需要覆盖全部原文。</span>
          </div>
        </div>
        <p v-else class="stage-hint">先点击原文片段选择范围，再选择一级标签和所需二级子类型。</p>
      </template>
    </section>

    <section class="teaching-editor-block" aria-labelledby="teaching-elements-title">
      <div class="teaching-editor-head">
        <div>
          <p class="stage-eyebrow">ELEMENT LIST</p>
          <h3 id="teaching-elements-title">要素列表（{{ modelValue.length }}）</h3>
        </div>
      </div>
      <p v-if="!modelValue.length" class="stage-hint">还没有要素。选择原文连续片段并添加后，会显示在这里。</p>
      <ol v-else class="teaching-answer-list" data-testid="elements-list">
        <li v-for="(element, index) in modelValue" :key="element.key" class="teaching-answer-item">
          <span class="teaching-answer-number">P{{ index + 1 }}</span>
          <div>
            <p class="teaching-answer-text">{{ elementText(element, fullText) }}</p>
            <p class="teaching-answer-meta">{{ elementTagText(element) }} · {{ element.start }}–{{ element.end }}</p>
          </div>
          <button
            v-if="!readonly"
            type="button"
            class="stage-button is-quiet is-small"
            data-testid="remove-element"
            @click="removeElement(element.key)"
          >
            移除
          </button>
        </li>
      </ol>
    </section>
  </div>
</template>

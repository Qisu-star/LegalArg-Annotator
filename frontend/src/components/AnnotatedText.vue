<script setup lang="ts">
import { computed } from 'vue'

export interface TextUnit {
  id: string
  start: number
  end: number
}

const props = withDefaults(
  defineProps<{
    text: string
    units: TextUnit[]
    selectedId?: string | null
    interactive?: boolean
    ariaLabel?: string
  }>(),
  { selectedId: null, interactive: true, ariaLabel: '带标注单元的文书原文' },
)
const emit = defineEmits<{ select: [id: string] }>()

type Part =
  | { kind: 'plain'; key: string; text: string }
  | { kind: 'unit'; key: string; id: string; index: number; text: string; start: number; end: number }

const parts = computed<Part[]>(() => {
  const valid = props.units
    .filter(
      (unit) =>
        Number.isInteger(unit.start) &&
        Number.isInteger(unit.end) &&
        unit.start >= 0 &&
        unit.end > unit.start &&
        unit.end <= props.text.length,
    )
    .sort((left, right) => left.start - right.start || left.end - right.end)

  const result: Part[] = []
  let cursor = 0
  let index = 0
  for (const unit of valid) {
    if (unit.start < cursor) continue
    if (unit.start > cursor) result.push({ kind: 'plain', key: `p-${cursor}`, text: props.text.slice(cursor, unit.start) })
    index += 1
    result.push({
      kind: 'unit',
      key: `u-${unit.id}`,
      id: unit.id,
      index,
      text: props.text.slice(unit.start, unit.end),
      start: unit.start,
      end: unit.end,
    })
    cursor = unit.end
  }
  if (cursor < props.text.length) result.push({ kind: 'plain', key: `p-${cursor}`, text: props.text.slice(cursor) })
  return result
})

function selectUnit(id: string) {
  if (props.interactive) emit('select', id)
}
</script>

<template>
  <div class="annotated-text" role="group" :aria-label="ariaLabel">
    <template v-for="part in parts" :key="part.key">
      <span v-if="part.kind === 'plain'">{{ part.text }}</span>
      <button
        v-else
        type="button"
        class="annotated-unit"
        :class="{ 'is-selected': part.id === selectedId }"
        :aria-pressed="part.id === selectedId"
        :aria-label="`切割单元 P${part.index}：${part.text}`"
        :disabled="!interactive"
        :data-unit-id="part.id"
        @click="selectUnit(part.id)"
      >
        <span class="annotated-unit-prefix" aria-hidden="true">P{{ part.index }}</span>{{ part.text }}
      </button>
    </template>
  </div>
</template>

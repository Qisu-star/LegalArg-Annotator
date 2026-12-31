<script setup lang="ts">
import { computed } from 'vue'
import type { CandidateBoundary, CuttingUnitRange } from '@/domain/cutting'
import { unitKey } from '@/domain/cutting'

const props = withDefaults(
  defineProps<{
    text: string
    baseOffset: number
    units: CuttingUnitRange[]
    boundaries: CandidateBoundary[]
    selectedKey?: string | null
    disabled?: boolean
    issue?: { start: number; end: number } | null
  }>(),
  { selectedKey: null, disabled: false, issue: null },
)
const emit = defineEmits<{
  select: [unit: CuttingUnitRange]
  split: [position: number]
}>()

interface Piece {
  key: string
  start: number
  end: number
  text: string
  unit: CuttingUnitRange | null
  unitIndex: number
  selected: boolean
  issue: boolean
}

const boundaryByPosition = computed(() => new Map(props.boundaries.map((boundary) => [boundary.position, boundary])))

const pieces = computed<Piece[]>(() => {
  const base = props.baseOffset
  const length = props.text.length
  const cuts = new Set<number>([0, length])
  const add = (position: number) => {
    const relative = position - base
    if (relative > 0 && relative < length) cuts.add(relative)
  }
  for (const unit of props.units) {
    add(unit.start)
    add(unit.end)
  }
  for (const boundary of props.boundaries) add(boundary.position)
  const relativeCuts = [...cuts].sort((left, right) => left - right)
  const result: Piece[] = []
  for (let index = 0; index < relativeCuts.length - 1; index += 1) {
    const start = relativeCuts[index]
    const end = relativeCuts[index + 1]
    const absoluteStart = base + start
    const absoluteEnd = base + end
    const unitIndex = props.units.findIndex(
      (unit) => unit.start <= absoluteStart && unit.end >= absoluteEnd,
    )
    const unit = unitIndex >= 0 ? props.units[unitIndex] : null
    result.push({
      key: `piece-${start}-${end}`,
      start: absoluteStart,
      end: absoluteEnd,
      text: props.text.slice(start, end),
      unit,
      unitIndex,
      selected: Boolean(unit && unitKey(unit) === props.selectedKey),
      issue: Boolean(props.issue && props.issue.start < absoluteEnd && props.issue.end > absoluteStart),
    })
  }
  return result
})

function selectUnit(unit: CuttingUnitRange) {
  if (!props.disabled) emit('select', { start: unit.start, end: unit.end })
}

function splitAt(position: number) {
  if (!props.disabled) emit('split', position)
}

function boundaryAt(position: number): CandidateBoundary | undefined {
  return boundaryByPosition.value.get(position)
}

function canSplitAt(position: number): boolean {
  return !props.disabled && props.units.some((unit) => unit.start < position && position < unit.end)
}

function boundaryLabel(position: number, kind: CandidateBoundary['kind']): string {
  const former = props.text[position - props.baseOffset - 1] ?? ''
  return `在“${former}”后${kind === 'primary' ? '一级边界' : '二级考查点'}拆分`
}

function pieceLabel(piece: Piece): string {
  if (!piece.unit) return piece.text
  return `切割单元 ${piece.unitIndex + 1}：${props.text.slice(piece.unit.start - props.baseOffset, piece.unit.end - props.baseOffset)}`
}
</script>

<template>
  <div class="cut-canvas" role="group" aria-label="裁判理由切割原文">
    <template v-for="piece in pieces" :key="piece.key">
      <button
        v-if="piece.unit"
        type="button"
        class="cut-piece is-unit"
        :class="{ 'is-selected': piece.selected, 'is-issue': piece.issue }"
        :disabled="disabled"
        :aria-pressed="piece.selected"
        :aria-label="pieceLabel(piece)"
        :title="pieceLabel(piece)"
        :data-unit="unitKey(piece.unit)"
        @click="selectUnit(piece.unit)"
      >{{ piece.text }}</button>
      <span v-else class="cut-piece is-gap" :class="{ 'is-issue': piece.issue }">{{ piece.text }}</span>
      <button
        v-if="piece.end < baseOffset + text.length && boundaryAt(piece.end)"
        type="button"
        class="cut-boundary"
        :class="[`is-${boundaryAt(piece.end)!.kind}`, { 'is-interactive': canSplitAt(piece.end) }]"
        :disabled="!canSplitAt(piece.end)"
        :aria-label="boundaryLabel(piece.end, boundaryAt(piece.end)!.kind)"
        :title="boundaryLabel(piece.end, boundaryAt(piece.end)!.kind)"
        data-testid="cutting-boundary"
        @click="splitAt(piece.end)"
      ></button>
    </template>
  </div>
</template>

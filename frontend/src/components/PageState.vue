<script setup lang="ts">
withDefaults(
  defineProps<{
    kind: 'loading' | 'empty' | 'error'
    title?: string
    description?: string
    retryLabel?: string
  }>(),
  { title: '', description: '', retryLabel: '重新加载' },
)
const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="stage-state" :class="`is-${kind}`" role="status" aria-live="polite">
    <span class="stage-state-mark" aria-hidden="true">{{ kind === 'loading' ? '…' : kind === 'error' ? '!' : '∅' }}</span>
    <div>
      <p class="stage-state-title">
        {{ title || (kind === 'loading' ? '正在加载…' : kind === 'error' ? '加载失败' : '暂无数据') }}
      </p>
      <p v-if="description" class="stage-state-text">{{ description }}</p>
      <slot />
    </div>
    <button v-if="kind === 'error'" type="button" class="stage-button is-secondary" @click="emit('retry')">
      {{ retryLabel }}
    </button>
  </div>
</template>

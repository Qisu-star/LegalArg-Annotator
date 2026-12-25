<script setup lang="ts">
withDefaults(defineProps<{ tone?: 'default' | 'inverse' }>(), { tone: 'default' })
</script>

<template>
  <span class="brand-mark" :class="`is-${tone}`">
    <span class="brand-seal" aria-hidden="true">法</span>
    <span class="brand-word">
      <strong class="brand-name">LegalArg<span class="brand-dot">·</span>Annotator</strong>
      <small class="brand-tag">法律论证标注与教学支持</small>
    </span>
  </span>
</template>

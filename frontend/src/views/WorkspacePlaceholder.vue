<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const title = computed(() => route.meta.title ?? '工作区')
const description = computed(() => route.meta.description ?? '')
const nextSpec = computed(() => route.meta.nextSpec ?? '后续 Spec')
</script>

<template>
  <section class="workspace-view" aria-labelledby="workspace-title">
    <p class="eyebrow">LEGALARG · WORKSPACE</p>
    <h1 id="workspace-title">{{ title }}</h1>
    <p class="workspace-description">{{ description }}</p>

    <div class="workspace-placeholder">
      <div class="placeholder-head">
        <span class="placeholder-badge">后续 Spec</span>
        <span class="placeholder-spec">{{ nextSpec }}</span>
      </div>
      <h2>页面内容尚未在这一批 UI 中展开</h2>
      <p>
        本页当前用于验证登录后的导航、默认入口与访问控制。具体页面内容、字段和操作将按对应
        Spec 逐项实现，不在 Spec 001 的范围内。
      </p>
      <div class="placeholder-rule" aria-hidden="true"></div>
      <p class="placeholder-note">已通过登录守卫 · 当前身份可见于右上角账号区</p>
    </div>
  </section>
</template>

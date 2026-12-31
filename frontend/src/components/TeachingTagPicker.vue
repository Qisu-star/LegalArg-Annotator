<script setup lang="ts">
import { computed } from 'vue'
import {
  NON_PROPOSITION_TAGS,
  PROPOSITION_TAGS,
  requiresSubType,
  subTypesForTag,
} from '@/domain/teaching'

const props = defineProps<{
  modelValue: { primaryTag: string; subType?: string }
}>()
const emit = defineEmits<{
  'update:modelValue': [value: { primaryTag: string; subType?: string }]
}>()

const availableSubTypes = computed(() => subTypesForTag(props.modelValue.primaryTag))
const needsSubType = computed(() => requiresSubType(props.modelValue.primaryTag))

function choosePrimary(code: string) {
  emit('update:modelValue', { primaryTag: code })
}

function chooseSubType(code: string) {
  emit('update:modelValue', { primaryTag: props.modelValue.primaryTag, subType: code })
}
</script>

<template>
  <div class="teaching-tag-picker">
    <fieldset class="teaching-tag-group">
      <legend>一级标签</legend>
      <div class="teaching-tag-block">
        <p class="teaching-tag-caption">非命题要素</p>
        <div class="teaching-tag-options">
          <button
            v-for="tag in NON_PROPOSITION_TAGS"
            :key="tag.code"
            type="button"
            class="teaching-tag-button"
            :class="{ 'is-selected': modelValue.primaryTag === tag.code }"
            :aria-pressed="modelValue.primaryTag === tag.code"
            :data-tag="tag.code"
            @click="choosePrimary(tag.code)"
          >
            <strong>{{ tag.code }}</strong>
            <span>{{ tag.name }}</span>
          </button>
        </div>
      </div>
      <div class="teaching-tag-block">
        <p class="teaching-tag-caption">命题要素</p>
        <div class="teaching-tag-options">
          <button
            v-for="tag in PROPOSITION_TAGS"
            :key="tag.code"
            type="button"
            class="teaching-tag-button"
            :class="{ 'is-selected': modelValue.primaryTag === tag.code }"
            :aria-pressed="modelValue.primaryTag === tag.code"
            :data-tag="tag.code"
            @click="choosePrimary(tag.code)"
          >
            <strong>{{ tag.code }}</strong>
            <span>{{ tag.name }}</span>
          </button>
        </div>
      </div>
    </fieldset>

    <fieldset v-if="needsSubType" class="teaching-tag-group teaching-subtype-group">
      <legend>{{ modelValue.primaryTag }} 的二级子类型（必选）</legend>
      <div class="teaching-tag-options">
        <button
          v-for="tag in availableSubTypes"
          :key="tag.code"
          type="button"
          class="teaching-tag-button"
          :class="{ 'is-selected': modelValue.subType === tag.code }"
          :aria-pressed="modelValue.subType === tag.code"
          :data-subtype="tag.code"
          @click="chooseSubType(tag.code)"
        >
          <strong>{{ tag.code }}</strong>
          <span>{{ tag.name }}</span>
        </button>
      </div>
      <p class="stage-hint">SM-C 为合同及合同解释（属于 SM）；GM 不包含 GM-C。</p>
    </fieldset>
    <p v-else-if="modelValue.primaryTag" class="stage-hint">
      该一级标签没有二级子类型，可直接添加。
    </p>
  </div>
</template>

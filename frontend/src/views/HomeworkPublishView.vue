<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ElementAnswerEditor from '@/components/ElementAnswerEditor.vue'
import PageState from '@/components/PageState.vue'
import RelationAnswerEditor from '@/components/RelationAnswerEditor.vue'
import {
  teachingRoleOf,
  type HomeworkDetail,
  type HomeworkGuide,
  type HomeworkType,
  type TeachingElement,
  type TeachingRelation,
} from '@/domain/teaching'
import {
  ELEMENT_REFERENCE_ANSWER,
  loadTeachingGuides,
  publishHomework,
  RELATION_ELEMENTS,
  RELATION_REFERENCE_ANSWER,
  TEACHING_DOCUMENT,
  TEACHING_SEGMENTS,
} from '@/mocks/teaching'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const role = computed(() => teachingRoleOf(session.user?.permissions ?? []))

const guides = ref<HomeworkGuide[]>([])
const state = ref<'loading' | 'ready' | 'error'>('loading')
const loadError = ref('')
const title = ref('')
const type = ref<HomeworkType>('element')
const guideId = ref('')
const elements = ref<TeachingElement[]>([])
const relations = ref<TeachingRelation[]>([])
const submitting = ref(false)
const submitError = ref('')
const published = ref<HomeworkDetail | null>(null)

const selectedTypeLabel = computed(() =>
  type.value === 'element' ? '命题标注作业' : '关系标注作业',
)

watch(type, () => {
  elements.value = []
  relations.value = []
  submitError.value = ''
})

watch(
  elements,
  () => {
    if (type.value === 'relation') relations.value = []
  },
  { deep: true, flush: 'sync' },
)

async function load() {
  if (role.value !== 'teacher') return
  state.value = 'loading'
  loadError.value = ''
  try {
    guides.value = await loadTeachingGuides()
    guideId.value ||= guides.value[0]?.id ?? ''
    state.value = 'ready'
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '无法加载创建作业所需选项'
    state.value = 'error'
  }
}

function fillSampleAnswer() {
  if (type.value === 'element') {
    elements.value = ELEMENT_REFERENCE_ANSWER.elements.map((element) => ({ ...element }))
    relations.value = []
  } else {
    elements.value = RELATION_ELEMENTS.map((element) => ({ ...element }))
    relations.value = RELATION_REFERENCE_ANSWER.relations.map((relation) => ({
      ...relation,
      operands: relation.operands.map((operand) => ({ ...operand })),
    }))
  }
  submitError.value = ''
}

function validate(): string {
  if (!title.value.trim()) return '请填写作业名称。'
  if (!guideId.value) return '请选择作业所用指南。'
  if (!elements.value.length) return '请至少设置一个参考答案要素。'
  if (type.value === 'relation' && !relations.value.length) {
    return '关系作业需要至少设置一条参考答案关系。'
  }
  return ''
}

async function submit() {
  if (submitting.value) return
  const message = validate()
  if (message) {
    submitError.value = message
    return
  }
  submitError.value = ''
  submitting.value = true
  try {
    published.value = await publishHomework({
      title: title.value.trim(),
      type: type.value,
      guideId: guideId.value,
      answer: {
        elements: elements.value.map((element) => ({ ...element })),
        relations: type.value === 'relation' ? relations.value.map((relation) => ({ ...relation })) : [],
      },
    })
  } catch (error) {
    submitError.value = error instanceof Error ? error.message : '发布作业失败，已填写内容仍保留'
  } finally {
    submitting.value = false
  }
}

onMounted(load)
</script>

<template>
  <section class="stage-page teaching-page" aria-labelledby="publish-homework-title">
    <RouterLink class="stage-back" to="/homework">← 返回作业列表</RouterLink>

    <template v-if="role !== 'teacher'">
      <PageState
        kind="error"
        title="当前身份不能发布作业"
        description="发布作业仅对具有教师权限位的用户开放。"
      />
    </template>

    <template v-else-if="published">
      <section class="teaching-success-panel" role="status" aria-labelledby="homework-published-title">
        <span class="teaching-success-mark" aria-hidden="true">✓</span>
        <p class="stage-eyebrow">HOMEWORK PUBLISHED</p>
        <h1 id="homework-published-title">作业已发布</h1>
        <p>
          《{{ published.title }}》已作为“{{ selectedTypeLabel }}”发布。学生现在可以在作业列表中看到并作答；
          发布后参考答案不可修改，本期不提供删除。
        </p>
        <div class="teaching-success-actions">
          <RouterLink class="stage-button is-primary" to="/homework">返回作业列表</RouterLink>
          <RouterLink
            class="stage-button is-secondary"
            :to="{ name: 'homework-detail', params: { homeworkId: published.id } }"
          >
            查看参考答案
          </RouterLink>
        </div>
      </section>
    </template>

    <template v-else>
      <header class="stage-page-head">
        <div>
          <p class="stage-eyebrow">HOMEWORK STUDIO</p>
          <h1 id="publish-homework-title">发布作业</h1>
          <p>选择作业类型与指南，在预切片段上直接设置参考答案；发布后立即对学生可见。</p>
        </div>
      </header>

      <PageState v-if="state === 'loading'" kind="loading" title="正在加载指南与模板文书…" />
      <PageState
        v-else-if="state === 'error'"
        kind="error"
        title="发布作业页面加载失败"
        :description="loadError"
        @retry="load"
      />

      <form v-else class="teaching-publish-form" @submit.prevent="submit">
        <section class="teaching-panel" aria-labelledby="publish-basic-title">
          <div class="teaching-panel-head">
            <div>
              <p class="stage-eyebrow">01 · BASICS</p>
              <h2 id="publish-basic-title">作业信息</h2>
            </div>
          </div>

          <label class="stage-field">
            <span>作业名称</span>
            <input
              v-model="title"
              data-testid="homework-title"
              type="text"
              placeholder="例如：违约责任要素标注练习"
              autocomplete="off"
            />
          </label>

          <fieldset class="teaching-type-choice">
            <legend>作业类型</legend>
            <div class="teaching-type-grid">
              <label class="teaching-type-card" :class="{ 'is-selected': type === 'element' }">
                <input v-model="type" type="radio" name="homework-type" value="element" />
                <span>
                  <strong>命题标注作业</strong>
                  <small>学生在预切片段上自行组成要素，并选择一级标签与子类型。</small>
                </span>
              </label>
              <label class="teaching-type-card" :class="{ 'is-selected': type === 'relation' }">
                <input v-model="type" type="radio" name="homework-type" value="relation" />
                <span>
                  <strong>关系标注作业</strong>
                  <small>教师指定可用要素集合，学生只在此基础上建立 S/A/J/M/I 关系。</small>
                </span>
              </label>
            </div>
          </fieldset>

          <div class="stage-form-grid">
            <label class="stage-field">
              <span>指南版本</span>
              <select v-model="guideId" data-testid="homework-guide">
                <option v-for="guide in guides" :key="guide.id" :value="guide.id">
                  {{ guide.name }} · {{ guide.version }}
                </option>
              </select>
            </label>
            <div class="stage-field">
              <span>文书与裁判理由</span>
              <p class="teaching-doc-summary">
                {{ TEACHING_DOCUMENT.name }} · 裁判理由范围
                {{ TEACHING_DOCUMENT.reasoningStart }}–{{ TEACHING_DOCUMENT.reasoningEnd }}
              </p>
              <small class="stage-hint">
                模板演示使用合成文书；正式文书导入、提取与范围确认将在教学后端接线后启用。
              </small>
            </div>
          </div>
        </section>

        <section class="teaching-panel" aria-labelledby="publish-answer-title">
          <div class="teaching-panel-head">
            <div>
              <p class="stage-eyebrow">02 · REFERENCE ANSWER</p>
              <h2 id="publish-answer-title">在线设置参考答案</h2>
            </div>
            <button
              type="button"
              class="stage-button is-secondary is-small"
              data-testid="fill-sample-answer"
              @click="fillSampleAnswer"
            >
              填入示例参考答案
            </button>
          </div>
          <p class="stage-hint">
            {{
              type === 'element'
                ? '在预切片段上选择连续范围，为参考答案要素选择一级标签及所需二级子类型。'
                : '先设置学生可用的要素集合与标签，再为参考答案建立关系；关系可引用已建立的关系。'
            }}
          </p>

          <ElementAnswerEditor
            v-model="elements"
            :segments="TEACHING_SEGMENTS"
            :full-text="TEACHING_DOCUMENT.fullText"
          />

          <RelationAnswerEditor
            v-if="type === 'relation'"
            v-model="relations"
            :elements="elements"
            :full-text="TEACHING_DOCUMENT.fullText"
          />
        </section>

        <p v-if="submitError" class="stage-alert is-error" role="alert" data-testid="publish-error">
          {{ submitError }}
        </p>

        <footer class="teaching-form-actions">
          <RouterLink class="stage-button is-quiet" to="/homework">取消</RouterLink>
          <button
            type="submit"
            class="stage-button is-primary"
            data-testid="publish-homework"
            :disabled="submitting"
          >
            {{ submitting ? '发布中…' : '发布作业' }}
          </button>
        </footer>
      </form>
    </template>
  </section>
</template>

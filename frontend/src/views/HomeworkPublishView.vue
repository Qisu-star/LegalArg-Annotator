<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ElementAnswerEditor from '@/components/ElementAnswerEditor.vue'
import PageState from '@/components/PageState.vue'
import RelationAnswerEditor from '@/components/RelationAnswerEditor.vue'
import { loadTeachingGuides, publishHomework, type HomeworkPublishPayload } from '@/api/teaching'
import { extractReasoning as requestReasoningExtraction, importDocument } from '@/api/tasks'
import {
  buildPrecutSegments,
  derivePrecutBoundaries,
  teachingRoleOf,
  type HomeworkDetail,
  type HomeworkGuide,
  type HomeworkType,
  type TeachingDocument,
  type TeachingElement,
  type TeachingRelation,
} from '@/domain/teaching'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const role = computed(() => teachingRoleOf(session.user?.permissions ?? []))

const guides = ref<HomeworkGuide[]>([])
const state = ref<'loading' | 'ready' | 'error'>('loading')
const loadError = ref('')
const title = ref('')
const type = ref<HomeworkType>('element')
const guideId = ref('')
const documentName = ref('')
const fileName = ref('')
const fullText = ref('')
const importing = ref(false)
const importError = ref('')
const reasoningText = ref('')
const reasoningStart = ref(0)
const reasoningEnd = ref(0)
const reasoningWarnings = ref<string[]>([])
const reasoningConfirmed = ref(false)
const extracting = ref(false)
const elements = ref<TeachingElement[]>([])
const relations = ref<TeachingRelation[]>([])
const submitting = ref(false)
const submitError = ref('')
const published = ref<HomeworkDetail | null>(null)

const selectedTypeLabel = computed(() =>
  type.value === 'element' ? '命题标注作业' : '关系标注作业',
)
const rangeValid = computed(
  () =>
    fullText.value.length > 0 &&
    Number.isInteger(reasoningStart.value) &&
    Number.isInteger(reasoningEnd.value) &&
    reasoningStart.value >= 0 &&
    reasoningStart.value < reasoningEnd.value &&
    reasoningEnd.value <= fullText.value.length,
)
const precutBoundaries = computed(() => {
  if (!reasoningConfirmed.value || !rangeValid.value) return []
  return derivePrecutBoundaries(
    fullText.value.slice(reasoningStart.value, reasoningEnd.value),
    reasoningStart.value,
  )
})
const teachingDocument = computed<TeachingDocument | null>(() => {
  if (!reasoningConfirmed.value || !rangeValid.value) return null
  return {
    name: documentName.value.trim(),
    fullText: fullText.value,
    reasoningStart: reasoningStart.value,
    reasoningEnd: reasoningEnd.value,
    precutBoundaries: precutBoundaries.value,
  }
})
const segments = computed(() =>
  teachingDocument.value ? buildPrecutSegments(teachingDocument.value) : [],
)
const reasoningRangeLabel = computed(() =>
  reasoningConfirmed.value && rangeValid.value
    ? `${reasoningStart.value} – ${reasoningEnd.value}`
    : '尚未确认',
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

function clearAnswer() {
  elements.value = []
  relations.value = []
}

function invalidateReasoning() {
  reasoningText.value = ''
  reasoningStart.value = 0
  reasoningEnd.value = 0
  reasoningWarnings.value = []
  reasoningConfirmed.value = false
  clearAnswer()
}

function invalidateRange() {
  clearAnswer()
  submitError.value = ''
}

async function load() {
  if (role.value !== 'teacher') return
  state.value = 'loading'
  loadError.value = ''
  try {
    guides.value = await loadTeachingGuides(session.accessToken)
    guideId.value ||= guides.value[0]?.id ?? ''
    state.value = 'ready'
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '无法加载创建作业所需选项'
    state.value = 'error'
  }
}

async function chooseFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  importError.value = ''
  if (!file) {
    fileName.value = ''
    return
  }
  importing.value = true
  try {
    const result = await importDocument(file, session.accessToken)
    fileName.value = result.fileName
    fullText.value = result.fullText
    if (!documentName.value.trim()) documentName.value = result.fileName
    invalidateReasoning()
  } catch (error) {
    importError.value = error instanceof Error ? error.message : '文书导入失败，请检查文件后重试'
  } finally {
    importing.value = false
  }
}

async function extractReasoning() {
  if (!fullText.value.trim()) {
    submitError.value = '请先导入或粘贴文书全文。'
    return
  }
  submitError.value = ''
  extracting.value = true
  try {
    const result = await requestReasoningExtraction(fullText.value, session.accessToken)
    reasoningText.value = result.text
    reasoningStart.value = result.start
    reasoningEnd.value = result.end
    reasoningWarnings.value = result.warnings
    reasoningConfirmed.value = true
    clearAnswer()
  } catch (error) {
    submitError.value = error instanceof Error ? error.message : '裁判理由提取失败，请稍后重试'
  } finally {
    extracting.value = false
  }
}

function validate(): string {
  if (!title.value.trim()) return '请填写作业名称。'
  if (!guideId.value) return '请选择作业所用指南。'
  if (!documentName.value.trim()) return '请填写文书名称。'
  if (!fullText.value.trim()) return '请导入或粘贴文书全文。'
  if (!reasoningConfirmed.value || !rangeValid.value) return '请先提取并确认裁判理由范围。'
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
    const payload: HomeworkPublishPayload = {
      title: title.value.trim(),
      type: type.value,
      guideId: guideId.value,
      document: {
        name: documentName.value.trim(),
        fullText: fullText.value,
        reasoningStart: reasoningStart.value,
        reasoningEnd: reasoningEnd.value,
      },
      answer: {
        elements: elements.value.map((element) => ({ ...element })),
        relations:
          type.value === 'relation'
            ? relations.value.map((relation) => ({
                ...relation,
                operands: relation.operands.map((operand) => ({ ...operand })),
              }))
            : [],
      },
    }
    published.value = await publishHomework(payload, session.accessToken)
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
          <p>导入文书并确认裁判理由范围，在预切片段上直接设置参考答案；发布后立即对学生可见。</p>
        </div>
      </header>

      <PageState v-if="state === 'loading'" kind="loading" title="正在加载指南…" />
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
              <small v-if="!guides.length" class="stage-hint">
                暂无可选指南，请联系管理员发布指南后重试。
              </small>
            </label>
          </div>
        </section>

        <section class="teaching-panel" aria-labelledby="publish-document-title">
          <div class="teaching-panel-head">
            <div>
              <p class="stage-eyebrow">02 · DOCUMENT</p>
              <h2 id="publish-document-title">导入文书并确认裁判理由</h2>
            </div>
            <span class="stage-hint">复用文书导入与裁判理由范围提取能力</span>
          </div>

          <div class="stage-form-grid">
            <label class="stage-field">
              <span>文书名称</span>
              <input
                v-model="documentName"
                data-testid="homework-document-name"
                type="text"
                placeholder="例如：某劳务合同纠纷案"
                autocomplete="off"
              />
            </label>
            <label class="stage-field">
              <span>上传文书文件</span>
              <input
                type="file"
                accept=".txt,.docx,.pdf"
                data-testid="homework-document-file"
                :disabled="importing"
                @change="chooseFile"
              />
              <small v-if="importing">正在导入并抽取全文…</small>
              <small v-else-if="fileName">已选择：{{ fileName }}</small>
            </label>
            <label class="stage-field stage-field-wide">
              <span>文书全文</span>
              <textarea
                v-model="fullText"
                data-testid="homework-document-text"
                rows="8"
                placeholder="粘贴裁判文书全文，或上传文件导入后核对全文。修改全文后需要重新提取裁判理由。"
                @input="invalidateReasoning"
              />
            </label>
          </div>
          <p v-if="importError" class="stage-alert is-error" role="alert">{{ importError }}</p>

          <div class="wizard-inline-actions">
            <button
              type="button"
              class="stage-button is-secondary"
              data-testid="homework-extract-reasoning"
              :disabled="extracting || !fullText.trim()"
              @click="extractReasoning"
            >
              {{ extracting ? '提取中…' : '提取裁判理由' }}
            </button>
            <span class="stage-range">已确认范围：{{ reasoningRangeLabel }}</span>
          </div>
          <div v-if="reasoningWarnings.length" class="stage-alert is-warning" role="status">
            <p v-for="warning in reasoningWarnings" :key="warning">{{ warning }}</p>
          </div>

          <div v-if="reasoningConfirmed" class="stage-form-grid">
            <label class="stage-field">
              <span>裁判理由起始偏移（含）</span>
              <input
                v-model.number="reasoningStart"
                data-testid="homework-reasoning-start"
                type="number"
                min="0"
                :max="fullText.length"
                @input="invalidateRange"
              />
            </label>
            <label class="stage-field">
              <span>裁判理由结束偏移（不含）</span>
              <input
                v-model.number="reasoningEnd"
                data-testid="homework-reasoning-end"
                type="number"
                :min="reasoningStart + 1"
                :max="fullText.length"
                @input="invalidateRange"
              />
            </label>
          </div>
          <p v-if="reasoningConfirmed" class="stage-hint">
            系统会按裁判理由范围内的一级边界生成预切片段；可手动校对起止偏移，修改后参考答案需重新设置。
          </p>
          <label v-if="reasoningText" class="stage-field">
            <span>提取到的裁判理由（只读预览）</span>
            <textarea :value="reasoningText" rows="5" readonly />
          </label>
        </section>

        <section class="teaching-panel" aria-labelledby="publish-answer-title">
          <div class="teaching-panel-head">
            <div>
              <p class="stage-eyebrow">03 · REFERENCE ANSWER</p>
              <h2 id="publish-answer-title">在线设置参考答案</h2>
            </div>
          </div>
          <p class="stage-hint">
            {{
              type === 'element'
                ? '在预切片段上选择连续范围，为参考答案要素选择一级标签及所需二级子类型。'
                : '先设置学生可用的要素集合与标签，再为参考答案建立关系；关系可引用已建立的关系。'
            }}
          </p>

          <PageState
            v-if="!segments.length"
            kind="empty"
            title="请先导入文书并确认裁判理由范围"
            description="提取并确认裁判理由后，系统会按预切边界生成片段，供你在线设置参考答案。"
          />
          <template v-else>
            <ElementAnswerEditor
              v-model="elements"
              :segments="segments"
              :full-text="fullText"
            />

            <RelationAnswerEditor
              v-if="type === 'relation'"
              v-model="relations"
              :elements="elements"
              :full-text="fullText"
            />
          </template>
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

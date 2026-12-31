<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import PageState from '@/components/PageState.vue'
import { listGuides } from '@/api/guides'
import type { GuideSummary } from '@/api/guides'
import { createTask, extractReasoning as requestReasoningExtraction, importDocument } from '@/api/tasks'
import { listAssignableUsers } from '@/api/users'
import type { AssignableUser } from '@/api/users'
import { SAMPLE_DOCUMENT } from '@/mocks/workspace'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()

const steps = ['选择指南', '导入文书', '提取裁判理由', '分配人员', '确认创建'] as const
const activeStep = ref(0)
const stepError = ref('')

const optionsState = ref<'loading' | 'ready' | 'error'>('loading')
const optionsError = ref('')
const guides = ref<GuideSummary[]>([])
const candidates = ref<AssignableUser[]>([])

const taskName = ref('')
const guideId = ref('')
const documentName = ref('')
const fileName = ref('')
const importing = ref(false)
const importError = ref('')
const fullText = ref('')
const reasoningText = ref('')
const reasoningStart = ref(0)
const reasoningEnd = ref(0)
const reasoningWarnings = ref<string[]>([])
const extracting = ref(false)

const annotatorIds = ref<string[]>([])
const adjudicatorId = ref('')
const expertId = ref('')

const submitting = ref(false)
const submitError = ref('')
const createdTask = ref<{ id: string; name: string } | null>(null)
const createdWarnings = ref<string[]>([])

const selectedGuide = computed(() => guides.value.find((guide) => guide.id === guideId.value) || null)
const expertCandidates = computed(() => candidates.value.filter((candidate) => candidate.expertEligible))
const adjudicatorAlsoAnnotator = computed(
  () => Boolean(adjudicatorId.value) && annotatorIds.value.includes(adjudicatorId.value),
)
const reasoningRangeLabel = computed(() =>
  reasoningText.value.trim() ? `${reasoningStart.value} – ${reasoningEnd.value}` : '尚未确认',
)

function userName(user: AssignableUser): string {
  return user.displayName ? `${user.displayName}（${user.username}）` : user.username
}

function userIdLabel(userId: string): string {
  const user = candidates.value.find((candidate) => candidate.id === userId)
  return user ? userName(user) : '—'
}

async function loadOptions() {
  optionsState.value = 'loading'
  try {
    const [guideList, userList] = await Promise.all([
      listGuides(session.accessToken),
      listAssignableUsers(session.accessToken),
    ])
    guides.value = guideList
    candidates.value = userList
    guideId.value ||= guideList[0]?.id ?? ''
    optionsState.value = 'ready'
  } catch (error) {
    optionsError.value = error instanceof Error ? error.message : '无法加载任务创建所需选项'
    optionsState.value = 'error'
  }
}

onMounted(loadOptions)

async function chooseFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  importError.value = ''
  if (!file) {
    fileName.value = ''
    return
  }
  if (!documentName.value.trim()) documentName.value = file.name.replace(/\.[^.]+$/, '')
  importing.value = true
  try {
    const result = await importDocument(file, session.accessToken)
    fileName.value = result.fileName
    fullText.value = result.fullText
    invalidateReasoning()
    stepError.value = ''
  } catch (error) {
    importError.value = error instanceof Error ? error.message : '文书导入失败，请检查文件后重试'
  } finally {
    importing.value = false
  }
}

function fillSampleDocument() {
  documentName.value = SAMPLE_DOCUMENT.name
  fullText.value = SAMPLE_DOCUMENT.fullText
  reasoningText.value = ''
  reasoningStart.value = 0
  reasoningEnd.value = 0
  reasoningWarnings.value = []
}

function invalidateReasoning() {
  reasoningText.value = ''
  reasoningStart.value = 0
  reasoningEnd.value = 0
  reasoningWarnings.value = []
}

async function extractReasoning() {
  if (!fullText.value.trim()) {
    stepError.value = '请先粘贴或导入裁判文书全文。'
    return
  }
  stepError.value = ''
  extracting.value = true
  try {
    const result = await requestReasoningExtraction(fullText.value, session.accessToken)
    reasoningText.value = result.text
    reasoningStart.value = result.start
    reasoningEnd.value = result.end
    reasoningWarnings.value = result.warnings
  } catch (error) {
    stepError.value = error instanceof Error ? error.message : '裁判理由提取失败，请稍后重试'
  } finally {
    extracting.value = false
  }
}

function syncRangeFromReasoning() {
  const trimmed = reasoningText.value.trim()
  if (!trimmed) {
    reasoningStart.value = 0
    reasoningEnd.value = 0
    return
  }
  const index = fullText.value.indexOf(trimmed)
  if (index >= 0) {
    reasoningStart.value = index
    reasoningEnd.value = index + trimmed.length
  }
}

function toggleAnnotator(id: string) {
  annotatorIds.value = annotatorIds.value.includes(id)
    ? annotatorIds.value.filter((item) => item !== id)
    : [...annotatorIds.value, id]
}

function validateStep(index: number): string {
  if (index === 0) {
    if (!taskName.value.trim()) return '请填写任务名称。'
    if (!selectedGuide.value) return '请选择任务所用的指南版本。'
    return ''
  }
  if (index === 1) {
    if (!documentName.value.trim()) return '请填写文档名称。'
    if (!fullText.value.trim()) return '请粘贴或导入裁判文书全文。'
    return ''
  }
  if (index === 2) {
    if (!reasoningText.value.trim()) return '请先提取裁判理由，或手工填写并核对范围。'
    if (
      !Number.isInteger(reasoningStart.value) ||
      !Number.isInteger(reasoningEnd.value) ||
      reasoningStart.value < 0 ||
      reasoningStart.value >= reasoningEnd.value ||
      reasoningEnd.value > fullText.value.length
    ) {
      return '裁判理由范围无效，请重新提取或核对文本。'
    }
    if (fullText.value.slice(reasoningStart.value, reasoningEnd.value).trim() !== reasoningText.value.trim()) {
      return '手动修改的裁判理由与起止偏移不一致，请重新提取或按原文校对。'
    }
    return ''
  }
  if (index === 3) {
    if (new Set(annotatorIds.value).size < 2) return '请至少选择 2 名不同的标注员。'
    if (!adjudicatorId.value) return '请选择 1 名裁定者。'
    if (expertId.value && !expertCandidates.value.some((candidate) => candidate.id === expertId.value)) {
      return '所选专家不具备专家权限位。'
    }
    return ''
  }
  return ''
}

function nextStep() {
  const message = validateStep(activeStep.value)
  if (message) {
    stepError.value = message
    return
  }
  stepError.value = ''
  if (activeStep.value < steps.length - 1) activeStep.value += 1
}

function previousStep() {
  stepError.value = ''
  if (activeStep.value > 0) activeStep.value -= 1
}

async function submitTask() {
  const message = validateStep(activeStep.value)
  if (message) {
    stepError.value = message
    return
  }
  if (activeStep.value < steps.length - 1) {
    nextStep()
    return
  }
  if (!selectedGuide.value) return
  stepError.value = ''
  submitError.value = ''
  submitting.value = true
  try {
    const result = await createTask(
      {
        name: taskName.value.trim(),
        guideId: selectedGuide.value.id,
        documents: [
          {
            name: documentName.value.trim(),
            fullText: fullText.value,
            reasoningStart: reasoningStart.value,
            reasoningEnd: reasoningEnd.value,
          },
        ],
        annotatorIds: [...annotatorIds.value],
        adjudicatorId: adjudicatorId.value,
        expertId: expertId.value || null,
      },
      session.accessToken,
    )
    createdTask.value = { id: result.id, name: result.name }
    createdWarnings.value = result.warnings
  } catch (error) {
    submitError.value = error instanceof Error ? error.message : '创建任务失败，请稍后重试；已填写内容已保留。'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="stage-page" aria-labelledby="task-create-title">
    <RouterLink class="stage-back" to="/my-tasks">← 返回我的任务</RouterLink>

    <header class="stage-page-head">
      <div>
        <p class="stage-eyebrow">TASK CREATION</p>
        <h1 id="task-create-title">创建标注任务</h1>
        <p>按五个步骤完成任务设置。创建成功后，任务立即进入切割标注阶段。</p>
      </div>
    </header>

    <section v-if="createdTask" class="creation-success" role="status" aria-labelledby="task-created-title">
      <span class="creation-success-mark" aria-hidden="true">✓</span>
      <p class="stage-eyebrow">TASK CREATED</p>
      <h2 id="task-created-title">任务已创建</h2>
      <p>
        《{{ createdTask.name }}》已进入<strong>切割标注</strong>阶段。任务创建后不可修改人员、文书或指南。
      </p>
      <dl class="summary-list">
        <div><dt>任务名称</dt><dd>{{ createdTask.name }}</dd></div>
        <div><dt>任务标识</dt><dd class="stage-mono">{{ createdTask.id }}</dd></div>
        <div><dt>初始状态</dt><dd>进行中</dd></div>
      </dl>
      <div v-if="createdWarnings.length" class="stage-alert is-warning" role="status">
        <p v-for="warning in createdWarnings" :key="warning">{{ warning }}</p>
      </div>
      <RouterLink class="stage-button is-primary" to="/my-tasks">返回我的任务</RouterLink>
    </section>

    <template v-else>
      <ol class="wizard-steps" aria-label="创建任务步骤">
        <li
          v-for="(step, index) in steps"
          :key="step"
          :class="{ 'is-active': index === activeStep, 'is-done': index < activeStep }"
          :aria-current="index === activeStep ? 'step' : undefined"
        >
          <span class="wizard-index">{{ String(index + 1).padStart(2, '0') }}</span>
          <span>{{ step }}</span>
        </li>
      </ol>

      <PageState v-if="optionsState === 'loading'" kind="loading" title="正在加载创建任务所需选项…" />
      <PageState
        v-else-if="optionsState === 'error'"
        kind="error"
        title="创建任务选项加载失败"
        :description="optionsError"
        @retry="loadOptions"
      />

      <div v-else class="creation-card">
        <p v-if="stepError" class="stage-alert is-error" role="alert">{{ stepError }}</p>

        <!-- 1. 选择指南 -->
        <section v-show="activeStep === 0" class="wizard-panel" aria-labelledby="wizard-step-title">
          <h2 id="wizard-step-title">选择指南与任务名称</h2>
          <p class="stage-hint">同一任务只能使用一份已发布指南；任务创建后不可更换。</p>
          <label class="stage-field">
            <span>任务名称</span>
            <input
              v-model="taskName"
              data-testid="task-name"
              type="text"
              placeholder="例如：网络服务合同违约金调减争议"
              autocomplete="off"
            />
          </label>
          <fieldset class="choice-set">
            <legend>指南版本</legend>
            <label
              v-for="guide in guides"
              :key="guide.id"
              class="choice-card"
              :class="{ 'is-selected': guide.id === guideId }"
            >
              <input v-model="guideId" type="radio" name="guide" :value="guide.id" />
              <span>
                <strong>{{ guide.name }}</strong>
                <small>{{ guide.version }} · {{ guide.used ? '已使用 · 只读' : '未使用' }} · {{ guide.summary }}</small>
              </span>
            </label>
            <p v-if="!guides.length" class="stage-hint">暂无可选指南，请联系管理员发布指南后重试。</p>
          </fieldset>
        </section>

        <!-- 2. 导入文书 -->
        <section v-show="activeStep === 1" class="wizard-panel" aria-labelledby="wizard-step-title">
          <h2 id="wizard-step-title">导入裁判文书</h2>
          <div class="stage-form-grid">
            <label class="stage-field">
              <span>文档名称</span>
              <input
                v-model="documentName"
                data-testid="document-name"
                type="text"
                placeholder="支持自定义命名，便于在本任务内区分文书"
                autocomplete="off"
                @input="invalidateReasoning"
              />
            </label>
            <label class="stage-field">
              <span>上传文书文件</span>
              <input type="file" accept=".txt,.docx,.pdf" :disabled="importing" @change="chooseFile" />
              <small v-if="importing">正在导入并抽取全文…</small>
              <small v-else-if="fileName">已选择：{{ fileName }}</small>
            </label>
            <label class="stage-field stage-field-wide">
              <span>文书全文</span>
              <textarea
                v-model="fullText"
                data-testid="document-text"
                rows="9"
                placeholder="粘贴裁判文书全文，或选择文件导入后核对全文。"
                @input="invalidateReasoning"
              />
            </label>
          </div>
          <p v-if="importError" class="stage-alert is-error" role="alert">{{ importError }}</p>
          <div class="wizard-inline-actions">
            <button type="button" class="stage-button is-secondary" @click="fillSampleDocument">填入示例文书</button>
            <span class="stage-hint">支持纯文本、Word、PDF；导入的全文可在本页手动核对。</span>
          </div>
        </section>

        <!-- 3. 提取并确认裁判理由 -->
        <section v-show="activeStep === 2" class="wizard-panel" aria-labelledby="wizard-step-title">
          <h2 id="wizard-step-title">提取并确认裁判理由</h2>
          <p class="stage-hint">系统会按文书类型定位裁判理由范围；结果可人工修改，需与起止偏移一致。</p>
          <div class="wizard-inline-actions">
            <button
              type="button"
              class="stage-button is-secondary"
              data-testid="extract-reasoning"
              :disabled="extracting"
              @click="extractReasoning"
            >
              {{ extracting ? '提取中…' : '提取裁判理由' }}
            </button>
            <span class="stage-range">已确认范围：{{ reasoningRangeLabel }}</span>
          </div>
          <div v-if="reasoningWarnings.length" class="stage-alert is-warning" role="status">
            <p v-for="warning in reasoningWarnings" :key="warning">{{ warning }}</p>
          </div>
          <label class="stage-field">
            <span>裁判理由全文（可手动修改）</span>
            <textarea
              v-model="reasoningText"
              data-testid="reasoning-text"
              rows="8"
              placeholder="提取结果会显示在这里，可手动调整并核对起止偏移。"
              @input="syncRangeFromReasoning"
            />
          </label>
        </section>

        <!-- 4. 分配人员 -->
        <section v-show="activeStep === 3" class="wizard-panel" aria-labelledby="wizard-step-title">
          <h2 id="wizard-step-title">分配人员</h2>
          <p class="stage-hint">至少选择 2 名不同标注员与 1 名裁定者；专家可选，但只能从具备专家权限位的用户中选择。</p>
          <fieldset class="choice-set">
            <legend>标注员 <span class="stage-required">至少 2 名</span></legend>
            <div class="choice-grid">
              <label
                v-for="candidate in candidates"
                :key="candidate.id"
                class="choice-card"
                :class="{ 'is-selected': annotatorIds.includes(candidate.id) }"
              >
                <input
                  type="checkbox"
                  :checked="annotatorIds.includes(candidate.id)"
                  :data-annotator="candidate.username"
                  @change="toggleAnnotator(candidate.id)"
                />
                <span>
                  <strong>{{ candidate.displayName || candidate.username }}</strong>
                  <small>{{ candidate.username }}</small>
                </span>
              </label>
            </div>
          </fieldset>

          <div class="stage-form-grid">
            <label class="stage-field">
              <span>裁定者（恰好 1 名）</span>
              <select v-model="adjudicatorId" data-testid="adjudicator-select">
                <option value="">请选择裁定者</option>
                <option v-for="candidate in candidates" :key="candidate.id" :value="candidate.id">
                  {{ userName(candidate) }}
                </option>
              </select>
            </label>
            <label class="stage-field">
              <span>专家（可选）</span>
              <select v-model="expertId" data-testid="expert-select">
                <option value="">不指定专家</option>
                <option v-for="candidate in expertCandidates" :key="candidate.id" :value="candidate.id">
                  {{ userName(candidate) }}
                </option>
              </select>
            </label>
          </div>
          <p v-if="adjudicatorAlsoAnnotator" class="stage-alert is-warning" role="status">
            该裁定者同时是本任务的标注员；创建仍可继续，裁定时需注意角色边界。
          </p>
          <p v-if="!expertCandidates.length" class="stage-hint">当前没有具备专家权限位的普通用户；专家为可选项，不指定也能创建。</p>
        </section>

        <!-- 5. 确认创建 -->
        <section v-show="activeStep === 4" class="wizard-panel" aria-labelledby="wizard-step-title">
          <h2 id="wizard-step-title">确认并创建任务</h2>
          <p class="stage-hint">请核对以下信息。创建成功后不能修改人员、文书或指南。</p>
          <dl class="summary-list">
            <div><dt>任务名称</dt><dd>{{ taskName }}</dd></div>
            <div><dt>指南版本</dt><dd>{{ selectedGuide?.name }} {{ selectedGuide?.version }}</dd></div>
            <div><dt>文书</dt><dd>{{ documentName }} · 裁判理由范围 {{ reasoningRangeLabel }}</dd></div>
            <div>
              <dt>标注员</dt>
              <dd>
                {{
                  annotatorIds
                    .map((id) => {
                      const user = candidates.find((candidate) => candidate.id === id)
                      return user ? user.displayName || user.username : id
                    })
                    .join('、')
                }}
              </dd>
            </div>
            <div><dt>裁定者</dt><dd>{{ userIdLabel(adjudicatorId) }}</dd></div>
            <div><dt>专家</dt><dd>{{ expertId ? userIdLabel(expertId) : '未指定' }}</dd></div>
          </dl>
          <p v-if="submitError" class="stage-alert is-error" role="alert">{{ submitError }}</p>
        </section>

        <footer class="wizard-actions">
          <button v-if="activeStep > 0" type="button" class="stage-button is-secondary" :disabled="submitting" @click="previousStep">
            上一步
          </button>
          <span class="wizard-actions-spacer" />
          <button
            v-if="activeStep < steps.length - 1"
            type="button"
            class="stage-button is-primary"
            data-testid="wizard-next"
            @click="nextStep"
          >
            下一步
          </button>
          <button
            v-else
            type="button"
            class="stage-button is-primary"
            data-testid="create-task"
            :disabled="submitting"
            @click="submitTask"
          >
            {{ submitting ? '创建中…' : '创建任务' }}
          </button>
        </footer>
      </div>
    </template>
  </section>
</template>

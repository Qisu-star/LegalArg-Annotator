<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import ArgumentDiagram from '@/components/ArgumentDiagram.vue'
import PageState from '@/components/PageState.vue'
import { ApiRequestError } from '@/api/errors'
import {
  createExport,
  downloadExport,
  getTaskResult,
  listTaskExports,
  uploadDiagramAssets,
  type CreateExportRequest,
  type DiagramExportFormat,
  type DocumentResult,
  type ExportFormat,
  type ExportRecord,
  type TaskResult,
} from '@/api/results'
import type { DiagramLayout } from '@/domain/diagram'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{ taskId: string }>()
const route = useRoute()
const session = useSessionStore()

type PageStateKind = 'loading' | 'ready' | 'empty' | 'not-completed' | 'error'
type ElementView = DocumentResult['elements'][number]
type RelationView = DocumentResult['relations'][number]
type SourceMapping = DocumentResult['sourceMappings'][number]
type RelationDisplay = {
  key: string
  kind: string
  expression: string
  source: SourceMapping | undefined
}
type DocumentDisplay = DocumentResult & {
  sourceByRef: Map<string, SourceMapping>
  relationDisplays: RelationDisplay[]
  diagramElements: Array<{ key: string; seq: number }>
  diagramLayout: DiagramLayout | null
}

interface DiagramExportResult {
  blob: Blob
  fileName: string
  mimeType: string
}

interface ArgumentDiagramExpose {
  renderSvg: () => Promise<DiagramExportResult>
  renderPng: () => Promise<DiagramExportResult>
  renderJpeg: () => Promise<DiagramExportResult>
}

const state = ref<PageStateKind>('loading')
const errorMessage = ref('')
const result = ref<TaskResult | null>(null)
const exports = ref<ExportRecord[]>([])
const format = ref<ExportFormat>('XLSX')
const fileName = ref('')
const creating = ref(false)
const exportMessage = ref('')
const exportError = ref('')
const downloadingId = ref<string | null>(null)
let pollTimer: ReturnType<typeof setInterval> | null = null
let pollBusy = false
const diagramRefs = new Map<string, ArgumentDiagramExpose>()

function setDiagramRef(docId: string, instance: unknown) {
  if (instance && typeof instance === 'object') {
    diagramRefs.set(docId, instance as ArgumentDiagramExpose)
  } else {
    diagramRefs.delete(docId)
  }
}

const formatOptions: Array<{ value: ExportFormat; label: string }> = [
  { value: 'XLSX', label: 'Excel（.xlsx）' },
  { value: 'JSON', label: 'JSON（.json）' },
  { value: 'PNG', label: '论证图示 PNG' },
  { value: 'JPG', label: '论证图示 JPG' },
  { value: 'SVG', label: '论证图示 SVG' },
]

const isImage = computed(() => format.value === 'PNG' || format.value === 'JPG' || format.value === 'SVG')
const imageFormat = computed<DiagramExportFormat | null>(() => {
  if (format.value === 'PNG' || format.value === 'JPG' || format.value === 'SVG') {
    return format.value
  }
  return null
})

const documentDisplays = computed<DocumentDisplay[]>(() => {
  if (!result.value) return []
  return result.value.documents.map((document) => {
    const sourceByRef = new Map(document.sourceMappings.map((mapping) => [mapping.objectRef, mapping]))
    const expressions = relationExpressions(document.relations, document.elements)
    return {
      ...document,
      sourceByRef,
      relationDisplays: document.relations.map((relation) => ({
        key: relation.key,
        kind: relation.kind,
        expression: expressions.get(relation.key) ?? `${relation.kind}(?)`,
        source: sourceByRef.get(`relation:${relation.key}`),
      })),
      diagramElements: document.elements.map((element) => ({ key: element.key, seq: element.seq })),
      diagramLayout: (document.layout as DiagramLayout | null) ?? null,
    }
  })
})

function relationExpressions(
  relations: RelationView[],
  elements: ElementView[],
): Map<string, string> {
  const ordinals = new Map(
    [...elements].sort((left, right) => left.seq - right.seq).map((element, index) => [
      element.key,
      index + 1,
    ]),
  )
  const relationByKey = new Map(relations.map((relation) => [relation.key, relation]))
  const cache = new Map<string, string>()
  const visiting = new Set<string>()
  function renderRelation(key: string): string {
    const cached = cache.get(key)
    if (cached) return cached
    if (visiting.has(key)) return `⟲${key}`
    const relation = relationByKey.get(key)
    if (!relation) return `?${key}`
    visiting.add(key)
    const rendered = `${relation.kind}(${relation.operands
      .map((operand) =>
        operand.kind === 'element'
          ? ordinals.has(operand.key)
            ? `P${ordinals.get(operand.key)}`
            : `?${operand.key}`
          : renderRelation(operand.key),
      )
      .join(', ')})`
    visiting.delete(key)
    cache.set(key, rendered)
    return rendered
  }
  for (const relation of relations) renderRelation(relation.key)
  return cache
}

function sourceTypeLabel(sourceType: string | undefined): string {
  if (sourceType === 'inherited') return '继承'
  if (sourceType === 'version') return '来源版本'
  if (sourceType === 'adjudicator') return '裁定者编辑'
  return '未知来源'
}

function sourceText(mapping: SourceMapping | undefined): string {
  if (!mapping) return '—'
  const base = sourceTypeLabel(mapping.sourceType)
  return mapping.sourceVersionId ? `${base}（${mapping.sourceVersionId}）` : base
}

function statusLabel(status: string): string {
  if (status === 'pending') return '排队中'
  if (status === 'running') return '生成中'
  if (status === 'completed') return '已完成'
  if (status === 'failed') return '失败'
  return status
}

function guideVersionText(version: string): string {
  return /^v/i.test(version) ? version : `v${version}`
}

function isActive(record: ExportRecord): boolean {
  return record.status === 'pending' || record.status === 'running'
}

function excerpt(fullText: string, start: number, end: number): string {
  return fullText.slice(start, end)
}

function newRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `export-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function stopPolling() {
  if (pollTimer !== null) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

function startPollingIfNeeded() {
  if (exports.value.some(isActive)) {
    if (pollTimer === null) {
      pollTimer = setInterval(() => void refreshExports(), 1000)
    }
  } else {
    stopPolling()
  }
}

async function refreshExports() {
  if (pollBusy) return
  pollBusy = true
  try {
    exports.value = await listTaskExports(props.taskId, session.accessToken)
    startPollingIfNeeded()
  } catch {
    // 进度刷新失败不覆盖已加载的最终结果；创建/下载操作仍会展示明确错误。
  } finally {
    pollBusy = false
  }
}

async function load() {
  stopPolling()
  state.value = 'loading'
  errorMessage.value = ''
  exportError.value = ''
  exportMessage.value = ''
  result.value = null
  exports.value = []
  diagramRefs.clear()
  try {
    const [resultData, exportData] = await Promise.all([
      getTaskResult(props.taskId, session.accessToken),
      listTaskExports(props.taskId, session.accessToken),
    ])
    result.value = resultData
    exports.value = exportData
    state.value = resultData.documents.length === 0 ? 'empty' : 'ready'
    startPollingIfNeeded()
    if (route.query.export === '1' && state.value === 'ready') {
      await nextTick()
      document.getElementById('task-export-section')?.scrollIntoView?.({ behavior: 'smooth' })
    }
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 409 && error.code === 'TASK_NOT_COMPLETED') {
      state.value = 'not-completed'
      return
    }
    errorMessage.value = error instanceof Error ? error.message : '无法加载任务结果，请稍后重试'
    state.value = 'error'
  }
}

async function submitExport() {
  if (creating.value) return
  exportError.value = ''
  exportMessage.value = ''
  if (fileName.value.trim() && /[<>:"/\\|?*\u0000-\u001f]/.test(fileName.value.trim())) {
    exportError.value = '文件名不能包含路径分隔符、控制字符或 < > : " | ? *'
    return
  }
  creating.value = true
  try {
    let diagramUploadId: string | undefined
    const uploadFormat = imageFormat.value
    if (uploadFormat) {
      if (!result.value || documentDisplays.value.length === 0) {
        exportError.value = '当前没有可渲染的最终裁定结果。'
        return
      }
      const rendered: File[] = []
      for (const [index, document] of documentDisplays.value.entries()) {
        const renderer = diagramRefs.get(document.docId)
        if (!renderer) {
          exportError.value = `第 ${index + 1} 份文书的图示尚未渲染完成，请稍后重试。`
          return
        }
        let renderResult: DiagramExportResult
        try {
          if (uploadFormat === 'SVG') renderResult = await renderer.renderSvg()
          else if (uploadFormat === 'PNG') renderResult = await renderer.renderPng()
          else renderResult = await renderer.renderJpeg()
        } catch {
          exportError.value = `第 ${index + 1} 份文书的图示渲染失败，请稍后重试。`
          return
        }
        if (!renderResult?.blob || renderResult.blob.size === 0) {
          exportError.value = `第 ${index + 1} 份文书的图示渲染结果为空，请稍后重试。`
          return
        }
        const extension = uploadFormat === 'SVG' ? 'svg' : uploadFormat === 'PNG' ? 'png' : 'jpg'
        rendered.push(
          new File([renderResult.blob], `argument-diagram-${index + 1}.${extension}`, {
            type: renderResult.mimeType,
          }),
        )
      }
      const uploaded = await uploadDiagramAssets(
        props.taskId,
        uploadFormat,
        rendered,
        session.accessToken,
      )
      diagramUploadId = uploaded.uploadId
    }
    const payload: CreateExportRequest = {
      format: format.value,
      requestId: newRequestId(),
    }
    if (fileName.value.trim()) payload.fileName = fileName.value.trim()
    if (diagramUploadId) payload.diagramUploadId = diagramUploadId
    const created = await createExport(props.taskId, payload, session.accessToken)
    exports.value = await listTaskExports(props.taskId, session.accessToken)
    exportMessage.value = `导出任务已创建：${created.fileName}（${statusLabel(created.status)}）`
    startPollingIfNeeded()
  } catch (error) {
    exportError.value = error instanceof Error ? error.message : '发起导出失败，请稍后重试'
  } finally {
    creating.value = false
  }
}

async function download(record: ExportRecord) {
  if (!record.downloadable || downloadingId.value) return
  downloadingId.value = record.id
  exportError.value = ''
  try {
    const blob = await downloadExport(record.id, session.accessToken)
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = record.fileName
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  } catch (error) {
    exportError.value = error instanceof Error ? error.message : '下载失败，请稍后重试'
  } finally {
    downloadingId.value = null
  }
}

watch(
  () => props.taskId,
  () => void load(),
)
onMounted(() => void load())
onBeforeUnmount(stopPolling)
</script>

<template>
  <section class="stage-page result-page" aria-labelledby="task-result-title">
    <RouterLink class="stage-back" to="/my-tasks">← 返回我的任务</RouterLink>

    <PageState v-if="state === 'loading'" kind="loading" title="正在加载最终结果…" />
    <PageState
      v-else-if="state === 'error'"
      kind="error"
      title="结果加载失败"
      :description="errorMessage"
      @retry="load"
    />
    <PageState
      v-else-if="state === 'not-completed'"
      kind="empty"
      title="任务尚未完成"
      description="最终结果与导出仅在全部文书的关系裁定确认、任务完成后提供。"
    >
      <RouterLink class="stage-button is-secondary" to="/my-tasks">返回我的任务</RouterLink>
    </PageState>
    <PageState
      v-else-if="state === 'empty'"
      kind="empty"
      title="暂无可导出内容"
      description="任务已完成，但当前没有可查看的最终裁定结果。"
    />

    <template v-else-if="result">
      <header class="stage-page-head result-head">
        <div>
          <p class="stage-eyebrow">TASK RESULT · 最终裁定已冻结</p>
          <h1 id="task-result-title">{{ result.taskName }} · 最终结果</h1>
          <p>
            指南：{{ result.guide.name }} {{ guideVersionText(result.guide.version) }} · 完成时间：{{ result.completedAt ?? '—' }}
            · 导出后不可再编辑；再次导出不会改变最终裁定数据。
          </p>
        </div>
        <span class="result-frozen-tag">结果已冻结</span>
      </header>

      <article
        v-for="document in documentDisplays"
        :key="document.docId"
        class="task-card result-document"
        :aria-label="`${document.name} 的最终裁定结果`"
      >
        <header class="result-document-head">
          <div>
            <h2>{{ document.name }}</h2>
            <p>
              最终裁定版本：<code>{{ document.finalAdjudicationVersionId }}</code>
              · 确认时间：{{ document.confirmedAt }}
            </p>
          </div>
          <div class="result-counts" aria-label="结果对象数量">
            <span>切割单元 {{ document.cuttingUnits.length }}</span>
            <span>要素 {{ document.elements.length }}</span>
            <span>关系 {{ document.relations.length }}</span>
          </div>
        </header>

        <details class="result-details">
          <summary>查看文书全文与裁判理由范围</summary>
          <p>裁判理由范围：{{ document.reasoningStart }}–{{ document.reasoningEnd }}（UTF-16 偏移，含起点不含终点）</p>
          <pre class="result-fulltext">{{ document.fullText }}</pre>
        </details>

        <section aria-label="统一切割单元">
          <h3>统一切割单元</h3>
          <div class="stage-table-wrap">
            <table class="stage-table">
              <thead>
                <tr>
                  <th scope="col">序号</th>
                  <th scope="col">原文</th>
                  <th scope="col">起止字符索引</th>
                  <th scope="col">来源</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="unit in document.cuttingUnits" :key="unit.key">
                  <td>P{{ unit.seq }}</td>
                  <td>{{ excerpt(document.fullText, unit.start, unit.end) }}</td>
                  <td>{{ unit.start }}–{{ unit.end }}</td>
                  <td>{{ sourceText(document.sourceByRef.get(`unit:${unit.key}`)) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section aria-label="统一要素">
          <h3>统一要素</h3>
          <div class="stage-table-wrap">
            <table class="stage-table">
              <thead>
                <tr>
                  <th scope="col">序号</th>
                  <th scope="col">原文</th>
                  <th scope="col">起止字符索引</th>
                  <th scope="col">一级标签</th>
                  <th scope="col">二级标签</th>
                  <th scope="col">来源</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="element in document.elements" :key="element.key">
                  <td>P{{ element.seq }}</td>
                  <td>{{ excerpt(document.fullText, element.start, element.end) }}</td>
                  <td>{{ element.start }}–{{ element.end }}</td>
                  <td>{{ element.primaryTag ?? '未分配' }}</td>
                  <td>{{ element.subType ?? '—' }}</td>
                  <td>{{ sourceText(document.sourceByRef.get(`element:${element.key}`)) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section aria-label="关系表达式">
          <h3>关系与嵌套表达式</h3>
          <p v-if="document.relationDisplays.length === 0" class="result-muted">该文书没有最终关系。</p>
          <ul v-else class="result-relation-list">
            <li v-for="relation in document.relationDisplays" :key="relation.key">
              <code>{{ relation.expression }}</code>
              <span class="result-muted">（{{ relation.kind }} · {{ relation.key }}）</span>
              <span class="result-relation-source">{{ sourceText(relation.source) }}</span>
            </li>
          </ul>
        </section>

        <section aria-label="论证图示" class="result-diagram">
          <h3>论证图示</h3>
          <p class="result-muted">
            图示由当前最终裁定版本的要素、关系与布局派生，只读展示；拖拽节点不会修改任何数据。
          </p>
          <ArgumentDiagram
            :ref="(el) => setDiagramRef(document.docId, el)"
            :elements="document.diagramElements"
            :relations="document.relations"
            :layout="document.diagramLayout"
            readonly
            :height="380"
            :aria-label="`${document.name} 的论证图示`"
          />
        </section>

        <details class="result-details">
          <summary>查看全部来源映射（{{ document.sourceMappings.length }} 项）</summary>
          <div class="stage-table-wrap">
            <table class="stage-table">
              <thead>
                <tr>
                  <th scope="col">对象</th>
                  <th scope="col">来源类型</th>
                  <th scope="col">来源版本</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="mapping in document.sourceMappings" :key="mapping.objectRef">
                  <td><code>{{ mapping.objectRef }}</code></td>
                  <td>{{ sourceTypeLabel(mapping.sourceType) }}</td>
                  <td><code>{{ mapping.sourceVersionId ?? '—' }}</code></td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      </article>

      <section id="task-export-section" class="task-card result-export" aria-labelledby="task-export-title">
        <header class="result-document-head">
          <div>
            <h2 id="task-export-title">导出结果</h2>
            <p>导出在后台异步生成，进度会自动刷新。导出完成后结果仅可查看，不能修改或删除。</p>
          </div>
        </header>

        <form class="result-export-form" @submit.prevent="submitExport">
          <div class="result-field">
            <label for="export-format">导出格式</label>
            <select id="export-format" v-model="format">
              <option v-for="option in formatOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>
          <div class="result-field">
            <label for="export-file-name">文件名（可选）</label>
            <input
              id="export-file-name"
              v-model="fileName"
              type="text"
              maxlength="120"
              placeholder="例如：阶段三结果；服务端会自动补扩展名"
            />
          </div>
          <div v-if="isImage" class="result-field result-field-wide">
            <p class="result-hint">
              将按当前最终裁定版本自动渲染每份文书的论证图示（PNG / JPG / SVG），再上传并创建导出；多份文书由服务端打包为压缩包。导出后不可再编辑。
            </p>
          </div>
          <div class="result-export-actions">
            <button type="submit" class="stage-button is-primary" :disabled="creating">
              {{ creating ? '正在创建…' : '发起导出' }}
            </button>
            <button type="button" class="stage-button is-secondary" @click="refreshExports">
              刷新导出状态
            </button>
          </div>
        </form>

        <p v-if="exportError" class="stage-alert is-warning" role="alert">{{ exportError }}</p>
        <p v-if="exportMessage" class="stage-alert is-success" role="status">{{ exportMessage }}</p>

        <h3>导出记录</h3>
        <p v-if="exports.length === 0" class="result-muted">暂无导出记录。</p>
        <ul v-else class="result-export-records">
          <li
            v-for="record in exports"
            :key="record.id"
            class="result-export-record"
            :data-export-id="record.id"
          >
            <div class="result-export-record-head">
              <strong>{{ record.fileName }}</strong>
              <span class="result-export-status" :class="`is-${record.status}`">{{ statusLabel(record.status) }}</span>
            </div>
            <p class="result-muted">
              {{ record.format }} · {{ record.guideVersion ?? '—' }} 指南版本 · 导出人 {{ record.requestedByName }}
              · 发起 {{ record.createdAt }}{{ record.completedAt ? ` · 完成 ${record.completedAt}` : '' }}
            </p>
            <div v-if="isActive(record)" class="result-progress">
              <div
                class="result-progress-track"
                role="progressbar"
                :aria-label="`${record.fileName} 导出进度`"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-valuenow="record.progress"
              >
                <span :style="{ width: `${record.progress}%` }"></span>
              </div>
              <span>{{ record.progress }}%</span>
            </div>
            <p v-if="record.status === 'failed'" class="result-export-error" role="alert">
              {{ record.failureReason ?? '导出生成失败，请重新发起导出。' }}
            </p>
            <button
              v-if="record.downloadable"
              type="button"
              class="stage-button is-secondary"
              :disabled="downloadingId === record.id"
              @click="download(record)"
            >
              {{ downloadingId === record.id ? '正在下载…' : '下载产物' }}
            </button>
          </li>
        </ul>
      </section>
    </template>
  </section>
</template>

<style scoped>
.result-head {
  align-items: center;
}

.result-frozen-tag {
  display: inline-flex;
  align-items: center;
  min-height: 30px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 999px;
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.result-document,
.result-export {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.result-document-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
}

.result-document-head h2,
.result-document h3,
.result-export h3 {
  margin: 0;
}

.result-document-head p {
  margin: 6px 0 0;
  color: var(--muted);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.result-counts {
  display: flex;
  gap: 10px;
  color: var(--muted);
  font-size: 12px;
  white-space: nowrap;
}

.result-details summary {
  color: var(--accent);
  cursor: pointer;
  font-size: 13px;
}

.result-fulltext {
  max-height: 280px;
  margin: 10px 0 0;
  padding: 12px;
  overflow: auto;
  border: 1px solid var(--border);
  border-radius: 5px;
  background: var(--paper-warm);
  color: var(--ink);
  font-family: var(--font-sans);
  font-size: 13px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.result-relation-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}

.result-relation-list li {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.result-relation-source {
  color: var(--muted);
  font-size: 12px;
}

.result-diagram {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding-top: 4px;
}

.result-diagram h3 {
  margin: 0;
}

.result-export-form {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
  gap: 14px;
}

.result-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.result-field-wide {
  grid-column: 1 / -1;
}

.result-field label {
  color: var(--ink-soft);
  font-size: 12px;
  font-weight: 600;
}

.result-field input,
.result-field select {
  min-height: 36px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 5px;
  background: var(--paper);
  color: var(--ink);
  font: inherit;
  font-size: 13px;
}

.result-hint,
.result-muted {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
}

.result-export-actions {
  grid-column: 1 / -1;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.result-export-records {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.result-export-record {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 5px;
}

.result-export-record-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.result-export-status {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--paper-warm);
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
}

.result-export-status.is-completed {
  color: var(--accent);
}

.result-export-status.is-failed {
  color: var(--cinnabar);
}

.result-progress {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--muted);
  font-size: 12px;
}

.result-progress-track {
  flex: 1;
  height: 8px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--border);
}

.result-progress-track span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--accent);
}

.result-export-error {
  margin: 0;
  color: var(--cinnabar);
  font-size: 12px;
}

@media (max-width: 760px) {
  .result-export-form {
    grid-template-columns: 1fr;
  }
}
</style>

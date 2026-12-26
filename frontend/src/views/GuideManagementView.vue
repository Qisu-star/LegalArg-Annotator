<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import PageState from '@/components/PageState.vue'
import { workspaceMock, type GuideItem } from '@/mocks/workspace'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const isAdmin = computed(() => session.user?.accountType === 'admin')

const guides = ref<GuideItem[]>([])
const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const selectedId = ref<string | null>(null)
const notice = ref('')

const showImport = ref(false)
const importName = ref('')
const importVersion = ref('')
const importContent = ref('')
const importTags = ref('')
const importFileName = ref('')
const extracting = ref(false)
const publishing = ref(false)
const importError = ref('')

const selectedGuide = computed(() => guides.value.find((guide) => guide.id === selectedId.value) || null)

async function loadGuides() {
  state.value = 'loading'
  try {
    guides.value = await workspaceMock.listGuides()
    selectedId.value = guides.value[0]?.id ?? null
    state.value = 'ready'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '无法加载指南，请稍后重试'
    state.value = 'error'
  }
}

onMounted(loadGuides)

function openImport() {
  showImport.value = true
  importError.value = ''
  notice.value = ''
}

function resetImport() {
  importName.value = ''
  importVersion.value = ''
  importContent.value = ''
  importTags.value = ''
  importFileName.value = ''
  importError.value = ''
}

function closeImport() {
  showImport.value = false
  resetImport()
}

function chooseImportFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  importFileName.value = file.name
  if (!importName.value.trim()) importName.value = file.name.replace(/\.[^.]+$/, '')
}

async function extractTags() {
  importError.value = ''
  if (!importContent.value.trim()) {
    importError.value = '请先粘贴指南全文，再提取标签体系。'
    return
  }
  extracting.value = true
  try {
    const candidates = await workspaceMock.extractGuideTags(importContent.value)
    importTags.value = candidates.join('\n')
  } catch (error) {
    importError.value = error instanceof Error ? error.message : '标签提取失败，请稍后重试'
  } finally {
    extracting.value = false
  }
}

async function publish() {
  importError.value = ''
  const tags = importTags.value
    .split('\n')
    .map((tag) => tag.trim())
    .filter(Boolean)
  if (!importName.value.trim() || !importVersion.value.trim() || !importContent.value.trim() || !tags.length) {
    importError.value = '请完整填写指南名称、版本号、指南全文与标签体系。'
    return
  }
  publishing.value = true
  try {
    const created = await workspaceMock.publishGuide({
      name: importName.value,
      version: importVersion.value,
      content: importContent.value,
      tags,
      sourceFileName: importFileName.value || undefined,
    })
    guides.value = [created, ...guides.value]
    selectedId.value = created.id
    notice.value = `已发布《${created.name}》${created.version}。`
    closeImport()
  } catch (error) {
    importError.value = error instanceof Error ? error.message : '发布失败，请稍后重试'
  } finally {
    publishing.value = false
  }
}
</script>

<template>
  <section class="stage-page" aria-labelledby="guides-title">
    <header class="stage-page-head">
      <div>
        <p class="stage-eyebrow">GUIDE LIBRARY</p>
        <h1 id="guides-title">指南列表</h1>
        <p>查看平台已发布的指南全文与标签体系；指南被任务引用后只读。</p>
      </div>
      <button v-if="isAdmin" type="button" class="stage-button is-primary" @click="openImport">
        ＋ 导入指南
      </button>
    </header>

    <p v-if="notice" class="stage-alert is-success" role="status">{{ notice }}</p>

    <section v-if="showImport" class="stage-editor guide-import" aria-labelledby="guide-import-title">
      <div class="guide-import-head">
        <div>
          <p class="stage-eyebrow">NEW GUIDE</p>
          <h2 id="guide-import-title">导入并发布指南</h2>
        </div>
        <button type="button" class="stage-button is-quiet is-small" :disabled="publishing" @click="closeImport">取消</button>
      </div>
      <div class="stage-form-grid">
        <label class="stage-field">
          <span>指南名称</span>
          <input v-model="importName" type="text" placeholder="例如：法律论证结构标注指南" autocomplete="off" />
        </label>
        <label class="stage-field">
          <span>版本号</span>
          <input v-model="importVersion" type="text" placeholder="例如：v1.0" autocomplete="off" />
        </label>
        <label class="stage-field stage-field-wide">
          <span>指南文件（可选）</span>
          <input type="file" accept=".txt,.md,.docx,.pdf" @change="chooseImportFile" />
          <small v-if="importFileName">已选择：{{ importFileName }}</small>
        </label>
        <label class="stage-field stage-field-wide">
          <span>指南全文</span>
          <textarea
            v-model="importContent"
            rows="6"
            placeholder="粘贴指南全文，或统一导入后由系统填入；发布前请核对内容。"
          />
        </label>
        <label class="stage-field stage-field-wide">
          <span>标签体系（每行一个标签）</span>
          <textarea v-model="importTags" rows="5" placeholder="可以先点击“提取标签体系”，再人工调整。" />
        </label>
      </div>
      <p v-if="importError" class="stage-alert is-error" role="alert">{{ importError }}</p>
      <div class="stage-editor-actions">
        <button type="button" class="stage-button is-secondary" :disabled="extracting || publishing" @click="extractTags">
          {{ extracting ? '提取中…' : '提取标签体系' }}
        </button>
        <button type="button" class="stage-button is-primary" :disabled="publishing" @click="publish">
          {{ publishing ? '发布中…' : '确认发布' }}
        </button>
      </div>
    </section>

    <PageState v-if="state === 'loading'" kind="loading" title="正在加载指南列表…" />
    <PageState
      v-else-if="state === 'error'"
      kind="error"
      title="指南加载失败"
      :description="errorMessage"
      @retry="loadGuides"
    />
    <PageState
      v-else-if="!guides.length"
      kind="empty"
      title="暂无指南"
      description="管理员发布指南后，所有登录用户都可以在这里查看全文与标签体系。"
    />

    <div v-else class="guide-layout">
      <nav class="guide-list" aria-label="已发布指南">
        <button
          v-for="guide in guides"
          :key="guide.id"
          type="button"
          class="guide-list-item"
          :class="{ 'is-active': guide.id === selectedId }"
          :aria-pressed="guide.id === selectedId"
          @click="selectedId = guide.id"
        >
          <strong>{{ guide.name }}</strong>
          <span>{{ guide.version }} · {{ guide.createdAt }}</span>
          <span class="guide-list-state" :class="guide.used ? 'is-used' : 'is-draft'">
            {{ guide.used ? '已使用 · 只读' : '未使用' }}
          </span>
        </button>
      </nav>

      <article v-if="selectedGuide" class="guide-detail" :aria-label="`指南详情：${selectedGuide.name}`">
        <header class="guide-detail-head">
          <div>
            <p class="stage-eyebrow">GUIDE DETAIL</p>
            <h2>{{ selectedGuide.name }}</h2>
            <p class="guide-meta">
              <span>{{ selectedGuide.version }}</span>
              <span>发布人：{{ selectedGuide.createdBy }}</span>
              <span>发布时间：{{ selectedGuide.createdAt }}</span>
            </p>
          </div>
          <span class="stage-badge" :class="selectedGuide.used ? 'is-success' : 'is-neutral'">
            {{ selectedGuide.used ? '已使用 · 只读' : '未使用' }}
          </span>
        </header>

        <p class="guide-summary">{{ selectedGuide.summary }}</p>

        <section class="guide-section" aria-labelledby="guide-content-title">
          <h3 id="guide-content-title">指南全文</h3>
          <div class="guide-content">{{ selectedGuide.content }}</div>
        </section>
        <section class="guide-section" aria-labelledby="guide-tags-title">
          <h3 id="guide-tags-title">标签体系</h3>
          <ul class="guide-tags" aria-label="指南标签体系">
            <li v-for="tag in selectedGuide.tags" :key="tag">{{ tag }}</li>
          </ul>
        </section>
        <p v-if="selectedGuide.used" class="stage-hint">该指南已被任务引用，当前页面仅提供只读查看，不提供修改、删除或下载入口。</p>
      </article>
    </div>
  </section>
</template>

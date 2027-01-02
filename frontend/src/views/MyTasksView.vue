<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import PageState from '@/components/PageState.vue'
import { listMyTasks } from '@/api/tasks'
import type { MyTaskItem } from '@/api/tasks'
import type { components } from '@/api/schema'
import { useSessionStore } from '@/stores/session'

const PAGE_SIZE = 5
const router = useRouter()
const session = useSessionStore()

const tasks = ref<MyTaskItem[]>([])
const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const actionNotice = ref('')
const keyword = ref('')
const page = ref(1)
const total = ref(0)
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
let loadSequence = 0

async function loadTasks() {
  const sequence = ++loadSequence
  actionNotice.value = ''
  state.value = 'loading'
  try {
    const result = await listMyTasks(session.accessToken, {
      q: keyword.value.trim() || undefined,
      page: page.value,
      pageSize: PAGE_SIZE,
    })
    if (sequence !== loadSequence) return
    tasks.value = result.items
    total.value = result.total
    state.value = 'ready'
  } catch (error) {
    if (sequence !== loadSequence) return
    errorMessage.value = error instanceof Error ? error.message : '无法加载任务，请稍后重试'
    state.value = 'error'
  }
}

function applyFilter() {
  page.value = 1
  void loadTasks()
}

function clearFilter() {
  keyword.value = ''
  applyFilter()
}

function goToPage(next: number) {
  page.value = Math.min(Math.max(next, 1), pageCount.value)
  void loadTasks()
}

function formatDateTime(value: string): string {
  return value.replace('T', ' ').slice(0, 16)
}

type MyTaskAction = components['schemas']['MyTaskAction']

function handleAction(task: MyTaskItem, action: MyTaskAction) {
  if (!action.enabled) return
  actionNotice.value = ''
  if (action.key === 'annotate' && action.stage === 'cutting' && action.docId) {
    void router.push({ name: 'cutting-workbench', params: { taskId: task.id, docId: action.docId } })
    return
  }
  if (action.key === 'annotate' && action.stage === 'element' && action.docId) {
    void router.push({ name: 'element-workbench', params: { taskId: task.id, docId: action.docId } })
    return
  }
  if (action.key === 'annotate' && action.stage === 'relation' && action.docId) {
    void router.push({ name: 'relation-workbench', params: { taskId: task.id, docId: action.docId } })
    return
  }
  if (action.key === 'adjudicate' && action.stage && action.docId) {
    void router.push({
      name: 'adjudication-workbench',
      params: { taskId: task.id, stage: action.stage, docId: action.docId },
    })
    return
  }
  if (action.key === 'comments' && action.adjudicationId) {
    const query: Record<string, string> = {}
    if (action.stage) query.stage = action.stage
    if (action.docId) query.docId = action.docId
    void router.push({
      name: 'adjudication-comments',
      params: { taskId: task.id, adjudicationId: action.adjudicationId },
      query,
    })
    return
  }
  if (action.key === 'result' || action.key === 'export') {
    void router.push({
      name: 'task-result',
      params: { taskId: task.id },
      query: action.key === 'export' ? { export: '1' } : undefined,
    })
    return
  }
  actionNotice.value = `“${action.label}”暂未开放：对应工作台将在后续阶段提供。`
}

onMounted(loadTasks)
</script>

<template>
  <section class="stage-page" aria-labelledby="my-tasks-title">
    <header class="stage-page-head">
      <div>
        <p class="stage-eyebrow">WORKBENCH</p>
        <h1 id="my-tasks-title">我的任务</h1>
        <p>查看本人参与的任务、当前角色与下一步入口。</p>
      </div>
      <RouterLink class="stage-button is-primary" to="/tasks/new">＋ 创建标注任务</RouterLink>
    </header>

    <div class="stage-toolbar">
      <label class="stage-filter" for="my-tasks-search">
        <span>任务名称</span>
        <input
          id="my-tasks-search"
          v-model="keyword"
          type="search"
          placeholder="输入关键词筛选任务"
          autocomplete="off"
          @input="applyFilter"
        />
      </label>
      <p class="stage-count" role="status">共 {{ total }} 项任务</p>
    </div>

    <PageState v-if="state === 'loading'" kind="loading" title="正在加载我的任务…" />
    <PageState
      v-else-if="state === 'error'"
      kind="error"
      title="任务加载失败"
      :description="errorMessage"
      @retry="loadTasks"
    />
    <PageState
      v-else-if="total === 0 && !keyword.trim()"
      kind="empty"
      title="暂时没有参与的任务"
      description="创建任务后，你会在“我的任务”中看到自己的角色与待办入口。"
    />
    <PageState
      v-else-if="!tasks.length"
      kind="empty"
      title="没有匹配的任务"
      description="换一个任务名称关键词试试。"
    >
      <button type="button" class="stage-button is-quiet" @click="clearFilter">清空筛选</button>
    </PageState>

    <template v-else>
      <p v-if="actionNotice" class="stage-alert is-warning" role="status">{{ actionNotice }}</p>
      <ul class="task-list">
      <li v-for="task in tasks" :key="task.id">
        <article class="task-card">
          <div class="task-card-head">
            <div>
              <h2>{{ task.name }}</h2>
              <p class="task-card-subline">创建者：{{ task.creator }} · 最近更新 {{ formatDateTime(task.updatedAt) }}</p>
            </div>
            <span class="stage-badge" :class="task.status === 'completed' ? 'is-success' : 'is-progress'">
              {{ task.status === 'completed' ? '已完成' : '进行中' }}
            </span>
          </div>

          <dl class="task-facts">
            <div>
              <dt>我的角色</dt>
              <dd class="stage-chip-row">
                <span v-for="role in task.roles" :key="role" class="stage-chip">{{ role }}</span>
              </dd>
            </div>
            <div>
              <dt>参与人员</dt>
              <dd>{{ task.participants }}</dd>
            </div>
            <div class="task-fact-wide">
              <dt>当前进度</dt>
              <dd>{{ task.stageSummary }}</dd>
            </div>
          </dl>

          <div class="task-actions" aria-label="任务入口">
            <button
              v-for="action in task.actions"
              :key="action.key"
              type="button"
              class="stage-button"
              :class="[action.enabled ? 'is-primary' : 'is-secondary', { 'is-soft-disabled': !action.enabled }]"
              :disabled="!action.enabled"
              :title="action.enabled ? action.label : (action.reason ?? undefined)"
              :data-action="action.key"
              :data-stage="action.stage ?? ''"
              @click="handleAction(task, action)"
            >
              {{ action.label }}
            </button>
          </div>
          <ul v-if="task.actions.some((action) => !action.enabled)" class="task-reasons">
            <li v-for="action in task.actions.filter((item) => !item.enabled)" :key="action.key">
              {{ action.label }}：{{ action.reason }}
            </li>
          </ul>
        </article>
      </li>
      </ul>

      <div class="stage-pagination" aria-label="我的任务分页">
        <p>第 {{ page }} / {{ pageCount }} 页</p>
        <div>
          <button
            type="button"
            class="stage-button is-secondary"
            :disabled="page <= 1"
            @click="goToPage(page - 1)"
          >
            上一页
          </button>
          <button
            type="button"
            class="stage-button is-secondary"
            :disabled="page >= pageCount"
            @click="goToPage(page + 1)"
          >
            下一页
          </button>
        </div>
      </div>
    </template>
  </section>
</template>

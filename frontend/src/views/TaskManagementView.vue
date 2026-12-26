<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import PageState from '@/components/PageState.vue'
import { workspaceMock, type ManagedTask } from '@/mocks/workspace'

const PAGE_SIZE = 5
const tasks = ref<ManagedTask[]>([])
const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const keyword = ref('')
const page = ref(1)

const filteredTasks = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  if (!query) return tasks.value
  return tasks.value.filter((task) => task.name.toLowerCase().includes(query))
})
const pageCount = computed(() => Math.max(1, Math.ceil(filteredTasks.value.length / PAGE_SIZE)))
const pagedTasks = computed(() => filteredTasks.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))

function applyFilter() {
  page.value = 1
}

function goToPage(next: number) {
  page.value = Math.min(Math.max(next, 1), pageCount.value)
}

async function loadTasks() {
  state.value = 'loading'
  try {
    tasks.value = await workspaceMock.listManagedTasks()
    page.value = 1
    state.value = 'ready'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '无法加载任务，请稍后重试'
    state.value = 'error'
  }
}

onMounted(loadTasks)

const exportStatusLabel: Record<string, string> = { completed: '已完成', running: '生成中', failed: '失败' }
</script>

<template>
  <section class="stage-page" aria-labelledby="task-admin-title">
    <header class="stage-page-head">
      <div>
        <p class="stage-eyebrow">ADMINISTRATION</p>
        <h1 id="task-admin-title">任务管理</h1>
        <p>查看全部任务的元数据与导出记录摘要。管理员不查看文书、标注或裁定内容，也不导出结果。</p>
      </div>
    </header>

    <div class="stage-toolbar">
      <label class="stage-filter" for="admin-task-search">
        <span>任务名称</span>
        <input
          id="admin-task-search"
          v-model="keyword"
          type="search"
          placeholder="输入关键词筛选任务"
          autocomplete="off"
          @input="applyFilter"
        />
      </label>
      <p class="stage-count" role="status">共 {{ filteredTasks.length }} 项任务</p>
    </div>

    <PageState v-if="state === 'loading'" kind="loading" title="正在加载任务管理列表…" />
    <PageState
      v-else-if="state === 'error'"
      kind="error"
      title="任务管理加载失败"
      :description="errorMessage"
      @retry="loadTasks"
    />
    <PageState
      v-else-if="!tasks.length"
      kind="empty"
      title="暂无任务"
      description="平台还没有创建任何任务。"
    />
    <PageState
      v-else-if="!filteredTasks.length"
      kind="empty"
      title="没有匹配的任务"
      description="换一个任务名称关键词试试。"
    >
      <button type="button" class="stage-button is-quiet" @click="keyword = ''; applyFilter()">清空筛选</button>
    </PageState>

    <template v-else>
      <div class="stage-table-wrap">
        <table class="stage-table" aria-label="全部任务元数据">
          <thead>
            <tr>
              <th scope="col">任务名称</th>
              <th scope="col">创建者</th>
              <th scope="col">标注员</th>
              <th scope="col">裁定者</th>
              <th scope="col">专家</th>
              <th scope="col">状态</th>
              <th scope="col">创建时间</th>
              <th scope="col">导出 / 冻结记录</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="task in pagedTasks" :key="task.id">
              <th scope="row">{{ task.name }}</th>
              <td>{{ task.creator }}</td>
              <td>{{ task.annotators.join('、') }}</td>
              <td>{{ task.adjudicator }}</td>
              <td>{{ task.expert || '—' }}</td>
              <td>
                <span class="stage-badge" :class="task.status === 'completed' ? 'is-success' : 'is-progress'">
                  {{ task.status === 'completed' ? '已完成' : '进行中' }}
                </span>
              </td>
              <td class="stage-nowrap">{{ task.createdAt }}</td>
              <td>
                <div v-if="task.exports.length" class="export-records">
                  <span v-for="record in task.exports" :key="`${record.format}-${record.createdAt}`" class="stage-chip">
                    {{ record.format }} · {{ exportStatusLabel[record.status] || record.status }}
                  </span>
                </div>
                <span v-else class="stage-muted">暂无导出</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="stage-pagination" aria-label="任务列表分页">
        <p>第 {{ page }} / {{ pageCount }} 页</p>
        <div>
          <button type="button" class="stage-button is-secondary" :disabled="page <= 1" @click="goToPage(page - 1)">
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

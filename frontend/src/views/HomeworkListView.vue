<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import PageState from '@/components/PageState.vue'
import { loadHomeworkList } from '@/api/teaching'
import {
  formatPercent,
  teachingRoleOf,
  type HomeworkSummary,
  type HomeworkType,
  type TeachingRole,
} from '@/domain/teaching'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const role = computed<TeachingRole | null>(() =>
  teachingRoleOf(session.user?.permissions ?? []),
)
const items = ref<HomeworkSummary[]>([])
const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')

function typeLabel(type: HomeworkType): string {
  return type === 'element' ? '命题标注作业' : '关系标注作业'
}

async function load() {
  if (!role.value) return
  state.value = 'loading'
  errorMessage.value = ''
  try {
    items.value = await loadHomeworkList(role.value, session.accessToken)
    state.value = 'ready'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '无法加载作业列表，请稍后重试'
    state.value = 'error'
  }
}

onMounted(load)
</script>

<template>
  <section class="stage-page teaching-page" aria-labelledby="homework-list-title">
    <header class="stage-page-head teaching-page-head">
      <div>
        <p class="stage-eyebrow">TEACHING WORKSPACE</p>
        <h1 id="homework-list-title">作业列表</h1>
        <p v-if="role === 'teacher'">
          查看你发布的标注练习，核对参考答案与学生整体完成情况。
        </p>
        <p v-else-if="role === 'student'">
          完成教师发布的命题或关系标注练习；提交一次后即可查看参考答案与差异。
        </p>
        <p v-else>作业列表仅对具有教师或学生权限位的用户开放。</p>
      </div>
      <RouterLink
        v-if="role === 'teacher'"
        class="stage-button is-primary"
        to="/homework/new"
        data-testid="publish-homework-link"
      >
        ＋ 发布作业
      </RouterLink>
    </header>

    <PageState
      v-if="!role"
      kind="error"
      title="当前身份无法使用教学作业"
      description="请使用具备教师或学生权限位的账号登录。"
    />

    <PageState v-else-if="state === 'loading'" kind="loading" title="正在加载作业列表…" />
    <PageState
      v-else-if="state === 'error'"
      kind="error"
      title="作业加载失败"
      :description="errorMessage"
      @retry="load"
    />
    <PageState
      v-else-if="!items.length"
      kind="empty"
      :title="role === 'teacher' ? '还没有发布作业' : '暂时没有已发布作业'"
      :description="
        role === 'teacher'
          ? '发布第一份命题或关系标注练习后，学生即可在作业列表中看到。'
          : '教师发布作业后，会显示在这里。'
      "
    >
      <RouterLink
        v-if="role === 'teacher'"
        class="stage-button is-secondary is-small"
        to="/homework/new"
      >
        发布第一份作业
      </RouterLink>
    </PageState>

    <template v-else>
      <div class="stage-toolbar teaching-list-toolbar">
        <p class="stage-count" role="status">共 {{ items.length }} 份作业</p>
        <p class="stage-hint">
          {{ role === 'teacher' ? '仅显示你本人发布的作业；不显示其他教师内容' : '作业与正式标注任务相互隔离' }}
        </p>
      </div>

      <ul class="teaching-homework-list">
        <li v-for="item in items" :key="item.id">
          <article class="teaching-homework-card" :data-homework-id="item.id">
            <header class="teaching-homework-head">
              <div>
                <p class="stage-eyebrow">{{ typeLabel(item.type) }}</p>
                <h2>{{ item.title }}</h2>
              </div>
              <span class="stage-badge is-success">已发布</span>
            </header>

            <dl class="teaching-homework-facts">
              <div>
                <dt>所属指南</dt>
                <dd>{{ item.guideName }} · {{ item.guideVersion }}</dd>
              </div>
              <div>
                <dt>发布时间</dt>
                <dd>{{ item.createdAt }}</dd>
              </div>
              <div v-if="role === 'teacher'">
                <dt>提交人数</dt>
                <dd>{{ item.submittedCount ?? 0 }} 人</dd>
              </div>
              <div v-else>
                <dt>我的状态</dt>
                <dd>
                  <template v-if="item.submitted">
                    已完成 · {{ formatPercent(item.score) }}
                  </template>
                  <template v-else>未做</template>
                </dd>
              </div>
            </dl>

            <footer class="teaching-homework-actions">
              <template v-if="role === 'teacher'">
                <RouterLink
                  class="stage-button is-primary is-small"
                  :to="{ name: 'homework-detail', params: { homeworkId: item.id } }"
                  data-testid="view-reference"
                >
                  查看参考答案
                </RouterLink>
                <RouterLink
                  class="stage-button is-secondary is-small"
                  :to="{ name: 'homework-stats', params: { homeworkId: item.id } }"
                  data-testid="view-stats"
                >
                  查看统计
                </RouterLink>
              </template>
              <template v-else>
                <RouterLink
                  v-if="item.submitted"
                  class="stage-button is-primary is-small"
                  :to="{ name: 'homework-result', params: { homeworkId: item.id } }"
                  data-testid="view-result"
                >
                  查看结果
                </RouterLink>
                <RouterLink
                  v-else
                  class="stage-button is-primary is-small"
                  :to="{ name: 'homework-do', params: { homeworkId: item.id } }"
                  data-testid="do-homework"
                >
                  做作业
                </RouterLink>
              </template>
            </footer>
          </article>
        </li>
      </ul>
    </template>
  </section>
</template>

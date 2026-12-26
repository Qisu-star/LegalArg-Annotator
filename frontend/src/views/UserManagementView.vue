<script setup lang="ts">
import { onMounted, ref } from 'vue'
import PageState from '@/components/PageState.vue'
import {
  workspaceMock,
  type RolePermission,
  type WorkspaceUser,
} from '@/mocks/workspace'

const PERMISSION_OPTIONS: Array<{ value: RolePermission; label: string; hint: string }> = [
  { value: 'expert', label: '专家', hint: '可被指定为任务专家；与教师可并存，与学生互斥' },
  { value: 'teacher', label: '教师', hint: '可发布作业与查看自己发布的作业；与学生互斥' },
  { value: 'student', label: '学生', hint: '可查看并完成作业；与教师、专家互斥' },
]

const users = ref<WorkspaceUser[]>([])
const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const editingUser = ref<WorkspaceUser | null>(null)
const draftPermissions = ref<RolePermission[]>([])
const saving = ref(false)
const saveNotice = ref('')
const saveError = ref('')

async function loadUsers() {
  state.value = 'loading'
  try {
    users.value = await workspaceMock.listUsers()
    state.value = 'ready'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '无法加载用户，请稍后重试'
    state.value = 'error'
  }
}

onMounted(loadUsers)

function permissionLabels(user: WorkspaceUser): string[] {
  if (user.accountType === 'admin') return ['系统管理员']
  if (!user.permissions.length) return ['普通用户']
  const labels: Record<RolePermission, string> = { student: '学生', teacher: '教师', expert: '专家' }
  return ['普通用户', ...user.permissions.map((permission) => labels[permission])]
}

function beginEdit(user: WorkspaceUser) {
  if (user.accountType === 'admin') return
  saveNotice.value = ''
  saveError.value = ''
  editingUser.value = user
  draftPermissions.value = [...user.permissions]
}

function cancelEdit() {
  editingUser.value = null
  draftPermissions.value = []
  saveError.value = ''
}

function togglePermission(permission: RolePermission) {
  const next = new Set(draftPermissions.value)
  if (next.has(permission)) {
    next.delete(permission)
  } else {
    if (permission === 'student') {
      next.delete('teacher')
      next.delete('expert')
    } else {
      next.delete('student')
    }
    next.add(permission)
  }
  draftPermissions.value = PERMISSION_OPTIONS.map((option) => option.value).filter((value) => next.has(value))
}

async function savePermissions() {
  if (!editingUser.value) return
  saving.value = true
  saveError.value = ''
  try {
    const updated = await workspaceMock.updateUserPermissions(editingUser.value.id, draftPermissions.value)
    users.value = users.value.map((user) => (user.id === updated.id ? updated : user))
    saveNotice.value = `已保存 ${updated.displayName || updated.username} 的权限位。`
    editingUser.value = null
    draftPermissions.value = []
  } catch (error) {
    saveError.value = error instanceof Error ? error.message : '保存失败，请稍后重试'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="stage-page" aria-labelledby="user-admin-title">
    <header class="stage-page-head">
      <div>
        <p class="stage-eyebrow">ADMINISTRATION</p>
        <h1 id="user-admin-title">用户管理</h1>
        <p>查看全体用户，并为普通用户授予或撤销学生、教师、专家权限位。</p>
      </div>
    </header>

    <p v-if="saveNotice" class="stage-alert is-success" role="status">{{ saveNotice }}</p>

    <PageState v-if="state === 'loading'" kind="loading" title="正在加载用户列表…" />
    <PageState
      v-else-if="state === 'error'"
      kind="error"
      title="用户列表加载失败"
      :description="errorMessage"
      @retry="loadUsers"
    />
    <PageState
      v-else-if="!users.length"
      kind="empty"
      title="暂无用户"
      description="平台还没有已注册账号。"
    />

    <div v-else class="stage-split">
      <div class="stage-table-wrap">
        <table class="stage-table" aria-label="用户列表">
          <thead>
            <tr>
              <th scope="col">用户</th>
              <th scope="col">账号</th>
              <th scope="col">账号类型</th>
              <th scope="col">权限位</th>
              <th scope="col">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="user in users" :key="user.id">
              <th scope="row">
                <span class="user-name">{{ user.displayName || user.username }}</span>
                <span class="user-subline">{{ user.username }}</span>
              </th>
              <td class="stage-mono">{{ user.username }}</td>
              <td>{{ user.accountType === 'admin' ? '系统管理员' : '普通用户' }}</td>
              <td>
                <div class="stage-chip-row">
                  <span
                    v-for="label in permissionLabels(user)"
                    :key="label"
                    class="stage-chip"
                    :class="{ 'is-admin': label === '系统管理员' }"
                  >
                    {{ label }}
                  </span>
                </div>
              </td>
              <td>
                <button
                  v-if="user.accountType === 'normal'"
                  type="button"
                  class="stage-button is-secondary is-small"
                  @click="beginEdit(user)"
                >
                  编辑权限
                </button>
                <button
                  v-else
                  type="button"
                  class="stage-button is-secondary is-small is-soft-disabled"
                  disabled
                  title="管理员账号不可修改权限位"
                >
                  不可编辑
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <aside v-if="editingUser" class="stage-editor" aria-labelledby="permission-editor-title">
        <p class="stage-eyebrow">PERMISSIONS</p>
        <h2 id="permission-editor-title">编辑权限位</h2>
        <p class="stage-editor-user">
          {{ editingUser.displayName || editingUser.username }}
          <span>{{ editingUser.username }}</span>
        </p>
        <fieldset class="stage-fieldset">
          <legend>选择该用户可获得的权限位</legend>
          <label v-for="option in PERMISSION_OPTIONS" :key="option.value" class="permission-option">
            <input
              type="checkbox"
              :value="option.value"
              :checked="draftPermissions.includes(option.value)"
              :data-permission="option.value"
              @change="togglePermission(option.value)"
            />
            <span>
              <strong>{{ option.label }}</strong>
              <small>{{ option.hint }}</small>
            </span>
          </label>
        </fieldset>
        <p class="stage-hint">当前选择：{{ draftPermissions.length ? draftPermissions.map((p) => PERMISSION_OPTIONS.find((o) => o.value === p)?.label).join(' · ') : '普通用户（无权限位）' }}</p>
        <p v-if="saveError" class="stage-alert is-error" role="alert">{{ saveError }}</p>
        <div class="stage-editor-actions">
          <button type="button" class="stage-button is-secondary" :disabled="saving" @click="cancelEdit">取消</button>
          <button type="button" class="stage-button is-primary" :disabled="saving" @click="savePermissions">
            {{ saving ? '保存中…' : '保存权限' }}
          </button>
        </div>
      </aside>
    </div>
  </section>
</template>

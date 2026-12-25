<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { usingMockAuth } from '@/api/auth'
import { AuthApiError } from '@/api/errors'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '@/api/mockAuth'
import type { AuthUser } from '@/api/types'
import BrandMark from '@/components/BrandMark.vue'
import { canAccess, defaultPathFor } from '@/router/access'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{ mode: 'login' | 'register' }>()

const route = useRoute()
const router = useRouter()
const session = useSessionStore()

const isLogin = computed(() => props.mode === 'login')
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? '/api'
const username = ref('')
const password = ref('')
const showPassword = ref(false)
const submitting = ref(false)
const fieldErrors = reactive({ username: '', password: '' })
const formError = ref('')
const notice = ref('')
const usernameInput = ref<HTMLInputElement | null>(null)
const passwordInput = ref<HTMLInputElement | null>(null)

function queryString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function resetForm() {
  username.value = isLogin.value ? queryString(route.query.username) : ''
  password.value = ''
  showPassword.value = false
  submitting.value = false
  fieldErrors.username = ''
  fieldErrors.password = ''
  formError.value = ''
  notice.value = isLogin.value && route.query.registered === '1' ? '注册成功，请使用新账号登录。' : ''
}

resetForm()
watch(() => props.mode, resetForm)

function focusFirstInvalid() {
  nextTick(() => {
    if (fieldErrors.username) {
      usernameInput.value?.focus()
    } else if (fieldErrors.password) {
      passwordInput.value?.focus()
    }
  })
}

function validateFields(): boolean {
  fieldErrors.username = username.value.trim() ? '' : '请输入用户名'
  fieldErrors.password = password.value ? '' : '请输入密码'
  if (fieldErrors.username || fieldErrors.password) {
    focusFirstInvalid()
    return false
  }
  return true
}

function applyError(error: unknown) {
  if (error instanceof AuthApiError) {
    if (error.code === 'VALIDATION_FAILED' || error.code === 'ACCOUNT_TAKEN') {
      fieldErrors.username = error.fieldErrors.username ?? ''
      fieldErrors.password = error.fieldErrors.password ?? ''
      if (!fieldErrors.username && !fieldErrors.password) {
        if (error.code === 'ACCOUNT_TAKEN') {
          fieldErrors.username = '该用户名已被占用，请更换后重试'
        } else {
          formError.value = error.message
        }
      }
      if (fieldErrors.username || fieldErrors.password) focusFirstInvalid()
    } else if (error.code === 'INVALID_CREDENTIALS') {
      formError.value = '用户名或密码错误，请重新输入。'
      nextTick(() => passwordInput.value?.focus())
    } else {
      formError.value = error.message || '操作失败，请稍后重试'
    }
    return
  }
  formError.value = '操作失败，请稍后重试'
}

function resolvePostLoginPath(user: AuthUser): string {
  const redirect = route.query.redirect
  if (typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//')) {
    const resolved = router.resolve(redirect)
    if (resolved.meta.requiresAuth && canAccess(user, resolved.meta.access)) {
      return redirect
    }
  }
  return defaultPathFor(user)
}

async function onSubmit() {
  if (submitting.value) return
  formError.value = ''
  if (!validateFields()) return

  submitting.value = true
  try {
    if (isLogin.value) {
      const user = await session.login(username.value, password.value)
      await router.replace(resolvePostLoginPath(user))
    } else {
      await session.register(username.value, password.value)
      await router.push({
        name: 'login',
        query: { registered: '1', username: username.value.trim() },
      })
    }
  } catch (error) {
    applyError(error)
  } finally {
    submitting.value = false
  }
}

function fillDemoAccount(id: string) {
  username.value = id
  password.value = DEMO_PASSWORD
  fieldErrors.username = ''
  fieldErrors.password = ''
  formError.value = ''
  notice.value = ''
  nextTick(() => passwordInput.value?.focus())
}
</script>

<template>
  <main class="auth-page">
    <div class="auth-frame">
      <aside class="auth-aside" aria-label="LegalArg-Annotator">
        <BrandMark tone="inverse" />

        <div class="auth-aside-copy">
          <p class="eyebrow eyebrow-on-dark">LEGAL ARGUMENT ANNOTATION</p>
          <h1>让裁判理由的<br />每一次论证，<br /><em>都有迹可循。</em></h1>
          <p class="auth-aside-lede">
            面向法学研究团队与师生的法律论证标注与教学支持平台。冷静、精确、可复核。
          </p>
        </div>

        <ol class="auth-steps" aria-label="标注流程">
          <li><span class="auth-step-index">01</span><strong>切割</strong><span>划分语义完整的论证单元</span></li>
          <li><span class="auth-step-index">02</span><strong>要素 / 标签</strong><span>标注要素与论证关系</span></li>
          <li><span class="auth-step-index">03</span><strong>裁定</strong><span>拼装版本并核对一致率</span></li>
        </ol>

        <p class="auth-aside-foot">Spec 001 · 账号注册登录与登录后导航</p>
      </aside>

      <section class="auth-panel" aria-labelledby="auth-title">
        <div class="auth-panel-top">
          <span class="auth-mode-badge">{{ isLogin ? '登录' : '注册' }}</span>
          <RouterLink v-if="isLogin" class="auth-top-link" :to="{ name: 'register' }">
            还没有账号？注册
          </RouterLink>
          <RouterLink v-else class="auth-top-link" :to="{ name: 'login' }">
            已有账号？返回登录
          </RouterLink>
        </div>

        <div class="auth-form-heading">
          <p class="eyebrow">{{ isLogin ? 'WELCOME BACK' : 'CREATE ACCOUNT' }}</p>
          <h2 id="auth-title">{{ isLogin ? '登录工作台' : '创建普通账号' }}</h2>
          <p>
            {{ isLogin
              ? '输入用户名与密码，继续你的标注、裁定或教学工作。'
              : '注册后获得普通用户账号；学生、教师或专家权限位由管理员另行授予。' }}
          </p>
        </div>

        <nav class="auth-switch" aria-label="登录或注册">
          <RouterLink :to="{ name: 'login' }" class="auth-switch-link" :class="{ 'is-active': isLogin }">
            登录
          </RouterLink>
          <RouterLink :to="{ name: 'register' }" class="auth-switch-link" :class="{ 'is-active': !isLogin }">
            注册
          </RouterLink>
        </nav>

        <div v-if="notice" class="form-notice" role="status">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
            <path d="M20 6 9 17l-5-5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span>{{ notice }}</span>
        </div>

        <div v-if="formError" class="form-alert" role="alert" data-testid="form-error">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v6M12 16.5v.1" stroke-linecap="round" />
          </svg>
          <span>{{ formError }}</span>
        </div>

        <form class="auth-form" novalidate :aria-busy="submitting" @submit.prevent="onSubmit">
          <div class="field">
            <label for="auth-username">用户名</label>
            <input
              id="auth-username"
              ref="usernameInput"
              v-model="username"
              name="username"
              type="text"
              autocomplete="username"
              placeholder="请输入用户名"
              :disabled="submitting"
              :aria-invalid="fieldErrors.username ? 'true' : undefined"
              :aria-describedby="fieldErrors.username ? 'auth-username-error' : undefined"
            />
            <p v-if="fieldErrors.username" id="auth-username-error" class="field-error" role="alert">
              {{ fieldErrors.username }}
            </p>
          </div>

          <div class="field">
            <label for="auth-password">密码</label>
            <div class="password-input-wrap">
              <input
                id="auth-password"
                ref="passwordInput"
                v-model="password"
                name="password"
                :type="showPassword ? 'text' : 'password'"
                :autocomplete="isLogin ? 'current-password' : 'new-password'"
                placeholder="请输入密码"
                :disabled="submitting"
                :aria-invalid="fieldErrors.password ? 'true' : undefined"
                :aria-describedby="fieldErrors.password ? 'auth-password-error' : undefined"
              />
              <button
                type="button"
                class="password-toggle"
                :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                :aria-pressed="showPassword"
                :disabled="submitting"
                @click="showPassword = !showPassword"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                  <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </button>
            </div>
            <p v-if="fieldErrors.password" id="auth-password-error" class="field-error" role="alert">
              {{ fieldErrors.password }}
            </p>
          </div>

          <button type="submit" class="auth-submit" :disabled="submitting">
            <span v-if="submitting" class="submit-spinner" aria-hidden="true"></span>
            {{ submitting ? (isLogin ? '登录中…' : '注册中…') : isLogin ? '登录' : '注册账号' }}
          </button>
        </form>

        <p class="auth-helper">
          {{ isLogin ? '尚无账号？' : '已经有账号？' }}
          <RouterLink :to="{ name: isLogin ? 'register' : 'login' }">
            {{ isLogin ? '创建一个普通账号' : '返回登录' }}
          </RouterLink>
        </p>

        <section v-if="isLogin && usingMockAuth" class="demo-accounts" aria-labelledby="demo-title">
          <div class="demo-heading">
            <h3 id="demo-title">演示账号</h3>
            <span>仅本地前端 mock，不代表真实认证</span>
          </div>
          <p class="demo-password">统一密码：<code>{{ DEMO_PASSWORD }}</code>。点击账号即可填入。</p>
          <div class="demo-grid">
            <button
              v-for="account in DEMO_ACCOUNTS"
              :key="account.id"
              type="button"
              class="demo-account"
              :title="account.hint"
              @click="fillDemoAccount(account.id)"
            >
              <strong>{{ account.label }}</strong>
              <span>{{ account.id }}</span>
            </button>
          </div>
        </section>

        <p v-if="!usingMockAuth" class="auth-env-note">
          当前使用真实认证接口（{{ apiBaseUrl }}）。
        </p>
      </section>
    </div>
  </main>
</template>

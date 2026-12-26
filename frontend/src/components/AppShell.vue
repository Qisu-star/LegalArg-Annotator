<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import BrandMark from '@/components/BrandMark.vue'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const route = useRoute()
const router = useRouter()

const accountOpen = ref(false)
const accountArea = ref<HTMLElement | null>(null)
const accountLabel = computed(
  () => session.user?.displayName?.trim() || session.user?.username || '—',
)

function closeAccountMenuOnOutside(event: PointerEvent) {
  if (!accountOpen.value) return
  const target = event.target
  if (target instanceof Node && accountArea.value && !accountArea.value.contains(target)) {
    accountOpen.value = false
  }
}

onMounted(() => document.addEventListener('pointerdown', closeAccountMenuOnOutside))
onBeforeUnmount(() => document.removeEventListener('pointerdown', closeAccountMenuOnOutside))

function dismissAccessNotice() {
  const query = { ...route.query }
  delete query.accessDenied
  router.replace({ path: route.path, query })
}

async function handleLogout() {
  accountOpen.value = false
  const returnTo = route.path
  await session.logout()
  await router.push({ name: 'login', query: { redirect: returnTo } })
}
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <div class="app-header-inner">
        <RouterLink class="brand-link" :to="session.defaultPath" aria-label="LegalArg-Annotator 工作台首页">
          <BrandMark />
        </RouterLink>

        <nav class="primary-nav" aria-label="主导航" data-testid="primary-nav">
          <RouterLink
            v-for="item in session.navItems"
            :key="item.to"
            :to="item.to"
            class="nav-link"
            active-class="is-active"
          >
            {{ item.label }}
          </RouterLink>
        </nav>

        <div ref="accountArea" class="account-area" @keydown.esc="accountOpen = false">
          <span class="account-user" data-testid="current-user">{{ accountLabel }}</span>
          <span class="account-tags" aria-label="账号类型与权限位">
            <span
              v-for="tag in session.roleTags"
              :key="tag"
              class="role-tag"
              :class="{ 'is-permission': tag !== '普通用户' && tag !== '系统管理员' }"
              data-testid="role-tag"
            >
              {{ tag }}
            </span>
          </span>
          <button
            type="button"
            class="account-trigger"
            :aria-expanded="accountOpen"
            aria-haspopup="menu"
            aria-controls="account-menu"
            aria-label="打开账户菜单"
            data-testid="account-trigger"
            @click="accountOpen = !accountOpen"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
              <circle cx="12" cy="8" r="3.5" />
              <path d="M5 20c.6-3.2 3.2-5 7-5s6.4 1.8 7 5" stroke-linecap="round" />
            </svg>
            <svg class="account-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <path d="m6 9 6 6 6-6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>

          <div v-if="accountOpen" id="account-menu" class="account-menu" role="menu" aria-label="账户菜单">
            <div class="account-menu-head">
              <span class="menu-kicker">当前账号</span>
              <strong>{{ accountLabel }}</strong>
              <span class="menu-tags">{{ session.roleTags.join(' · ') }}</span>
            </div>
            <div class="account-menu-rule" aria-hidden="true"></div>
            <button type="button" class="account-menu-item" role="menuitem" data-testid="logout" @click="handleLogout">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                <path d="M10 5H5v14h5M14 8l4 4-4 4M18 12H9" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              退出登录
            </button>
          </div>
        </div>
      </div>
    </header>

    <main id="main-content" class="app-main">
      <div v-if="route.query.accessDenied === '1'" class="access-notice" role="alert" data-testid="access-notice">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
          <path d="M12 3 2.8 19h18.4L12 3z" stroke-linejoin="round" />
          <path d="M12 9v4M12 16.5v.1" stroke-linecap="round" />
        </svg>
        <span>当前账号无权访问该页面，已返回有权限的页面。</span>
        <button type="button" class="notice-dismiss" @click="dismissAccessNotice">关闭</button>
      </div>
      <RouterView />
    </main>
  </div>
</template>

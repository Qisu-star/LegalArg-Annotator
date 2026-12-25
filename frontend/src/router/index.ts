import { createRouter, createWebHistory, type RouteRecordRaw, type RouterHistory } from 'vue-router'
import AppShell from '@/components/AppShell.vue'
import AuthView from '@/views/AuthView.vue'
import WorkspacePlaceholder from '@/views/WorkspacePlaceholder.vue'
import { useSessionStore } from '@/stores/session'
import { canAccess, type AccessRule } from './access'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    publicOnly?: boolean
    access?: AccessRule
    title?: string
    description?: string
    nextSpec?: string
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: AuthView,
    props: { mode: 'login' },
    meta: { publicOnly: true, title: '登录' },
  },
  {
    path: '/register',
    name: 'register',
    component: AuthView,
    props: { mode: 'register' },
    meta: { publicOnly: true, title: '注册' },
  },
  {
    path: '/',
    component: AppShell,
    meta: { requiresAuth: true },
    children: [
      {
        path: 'my-tasks',
        name: 'my-tasks',
        component: WorkspacePlaceholder,
        meta: {
          access: 'normal',
          title: '我的任务',
          description: '查看本人参与的任务、我的角色与下一步入口。',
          nextSpec: 'Spec 005 · 我的任务',
        },
      },
      {
        path: 'tasks',
        name: 'tasks',
        component: WorkspacePlaceholder,
        meta: {
          access: 'admin',
          title: '任务管理',
          description: '系统管理员查看全部任务元数据与导出记录摘要，不查看任务内容。',
          nextSpec: 'Spec 005 · 管理员任务管理',
        },
      },
      {
        path: 'guides',
        name: 'guides',
        component: WorkspacePlaceholder,
        meta: {
          access: 'any',
          title: '指南列表',
          description: '查看平台已发布的指南与版本，选择任务所用的指南。',
          nextSpec: 'Spec 003 · 指南管理',
        },
      },
      {
        path: 'homework',
        name: 'homework',
        component: WorkspacePlaceholder,
        meta: {
          access: 'teaching',
          title: '作业列表',
          description: '教师发布与管理作业，学生作答并查看结果；仅具备教师或学生权限位可见。',
          nextSpec: 'Spec 014–016 · 教学作业',
        },
      },
      {
        path: 'users',
        name: 'users',
        component: WorkspacePlaceholder,
        meta: {
          access: 'admin',
          title: '用户管理',
          description: '系统管理员查看全体用户并管理学生、教师、专家权限位。',
          nextSpec: 'Spec 002 · 用户与权限位管理',
        },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    redirect: '/',
  },
]

/**
 * 路由守卫按 Spec 001 BR-04–06：
 * - 未登录进入受保护页面 → 登录页，并保留原目标；
 * - 已登录访问无权限页面 → 回到该身份默认入口并显示提示；
 * - 已登录访问登录/注册页 → 回到默认入口。
 */
export function createAppRouter(history?: RouterHistory) {
  const router = createRouter({
    history: history ?? createWebHistory(import.meta.env.BASE_URL),
    routes,
  })

  router.beforeEach((to) => {
    const session = useSessionStore()

    if (to.path === '/') {
      return session.isAuthenticated ? session.defaultPath : { name: 'login' }
    }

    if (to.meta.requiresAuth) {
      if (!session.isAuthenticated || !session.user) {
        return { name: 'login', query: { redirect: to.fullPath } }
      }
      if (!canAccess(session.user, to.meta.access)) {
        return { path: session.defaultPath, query: { accessDenied: '1' } }
      }
    }

    if (to.meta.publicOnly && session.isAuthenticated) {
      return session.defaultPath
    }

    return true
  })

  router.afterEach((to) => {
    document.title = to.meta.title ? `${to.meta.title} · LegalArg-Annotator` : 'LegalArg-Annotator'
  })

  return router
}

export default createAppRouter()

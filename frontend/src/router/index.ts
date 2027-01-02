import { createRouter, createWebHistory, type RouteRecordRaw, type RouterHistory } from 'vue-router'
import AppShell from '@/components/AppShell.vue'
import AdjudicationCommentsView from '@/views/AdjudicationCommentsView.vue'
import AdjudicationWorkbenchView from '@/views/AdjudicationWorkbenchView.vue'
import AuthView from '@/views/AuthView.vue'
import CuttingWorkbenchView from '@/views/CuttingWorkbenchView.vue'
import ElementWorkbenchView from '@/views/ElementWorkbenchView.vue'
import GuideManagementView from '@/views/GuideManagementView.vue'
import HomeworkDetailView from '@/views/HomeworkDetailView.vue'
import HomeworkDoView from '@/views/HomeworkDoView.vue'
import HomeworkListView from '@/views/HomeworkListView.vue'
import HomeworkPublishView from '@/views/HomeworkPublishView.vue'
import HomeworkResultView from '@/views/HomeworkResultView.vue'
import HomeworkStatsView from '@/views/HomeworkStatsView.vue'
import MyTasksView from '@/views/MyTasksView.vue'
import RelationWorkbenchView from '@/views/RelationWorkbenchView.vue'
import TaskCreationView from '@/views/TaskCreationView.vue'
import TaskManagementView from '@/views/TaskManagementView.vue'
import TaskResultView from '@/views/TaskResultView.vue'
import UserManagementView from '@/views/UserManagementView.vue'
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
        component: MyTasksView,
        meta: {
          access: 'normal',
          title: '我的任务',
          description: '查看本人参与的任务、我的角色与下一步入口。',
        },
      },
      {
        path: 'my-tasks/:taskId/cutting/:docId',
        name: 'cutting-workbench',
        component: CuttingWorkbenchView,
        props: true,
        meta: {
          access: 'normal',
          title: '切割工作台',
          description: '按两级切割模型合并、拆分和校正切割单元。',
        },
      },
      {
        path: 'my-tasks/:taskId/element/:docId',
        name: 'element-workbench',
        component: ElementWorkbenchView,
        props: true,
        meta: {
          access: 'normal',
          title: '要素标注工作台',
          description: '在统一切割结果上为每个要素分配一级/二级标签，保存草稿并提交。',
        },
      },
      {
        path: 'my-tasks/:taskId/relation/:docId',
        name: 'relation-workbench',
        component: RelationWorkbenchView,
        props: true,
        meta: {
          access: 'normal',
          title: '关系标注工作台',
          description: '在统一要素上建立嵌套关系、查看图示并提交关系版本。',
        },
      },
      {
        path: 'my-tasks/:taskId/adjudicate/:stage/:docId',
        name: 'adjudication-workbench',
        component: AdjudicationWorkbenchView,
        props: true,
        meta: {
          access: 'normal',
          title: '裁定工作台',
          description: '对比提交版本、拼装裁定结果、确认采纳，或全部打回、取消与移交专家。',
        },
      },
      {
        path: 'my-tasks/:taskId/comments/:adjudicationId',
        name: 'adjudication-comments',
        component: AdjudicationCommentsView,
        props: true,
        meta: {
          access: 'normal',
          title: '打回批注',
          description: '查看最近一次打回的批注并据此重新标注、重新提交。',
        },
      },
      {
        path: 'my-tasks/:taskId/result',
        name: 'task-result',
        component: TaskResultView,
        props: true,
        meta: {
          access: 'normal',
          title: '任务结果',
          description: '参与者查看任务最终裁定结果，并异步导出图示与标注数据。',
        },
      },
      {
        path: 'tasks/new',
        name: 'task-create',
        component: TaskCreationView,
        meta: {
          access: 'normal',
          title: '创建标注任务',
          description: '选择指南与文书、确认裁判理由范围、分配人员并创建任务。',
        },
      },
      {
        path: 'tasks',
        name: 'tasks',
        component: TaskManagementView,
        meta: {
          access: 'admin',
          title: '任务管理',
          description: '系统管理员查看全部任务元数据与导出记录摘要，不查看任务内容。',
        },
      },
      {
        path: 'guides',
        name: 'guides',
        component: GuideManagementView,
        meta: {
          access: 'any',
          title: '指南列表',
          description: '查看平台已发布的指南与版本，选择任务所用的指南。',
        },
      },
      {
        path: 'homework',
        name: 'homework',
        component: HomeworkListView,
        meta: {
          access: 'teaching',
          title: '作业列表',
          description: '教师发布与管理作业，学生作答并查看结果；仅具备教师或学生权限位可见。',
        },
      },
      {
        path: 'homework/new',
        name: 'homework-publish',
        component: HomeworkPublishView,
        meta: {
          access: 'teaching',
          title: '发布作业',
          description: '教师设置命题或关系标注作业及参考答案并发布。',
        },
      },
      {
        path: 'homework/:homeworkId/do',
        name: 'homework-do',
        component: HomeworkDoView,
        props: true,
        meta: {
          access: 'teaching',
          title: '做作业',
          description: '学生在预切片段上完成命题或关系标注作业。',
        },
      },
      {
        path: 'homework/:homeworkId/result',
        name: 'homework-result',
        component: HomeworkResultView,
        props: true,
        meta: {
          access: 'teaching',
          title: '作业结果',
          description: '学生查看本人作答、参考答案、差异与正确率。',
        },
      },
      {
        path: 'homework/:homeworkId/stats',
        name: 'homework-stats',
        component: HomeworkStatsView,
        props: true,
        meta: {
          access: 'teaching',
          title: '作业统计',
          description: '教师查看本人作业的提交人数与平均正确率。',
        },
      },
      {
        path: 'homework/:homeworkId',
        name: 'homework-detail',
        component: HomeworkDetailView,
        props: true,
        meta: {
          access: 'teaching',
          title: '作业与参考答案',
          description: '教师查看本人作业、题目与参考答案。',
        },
      },
      {
        path: 'users',
        name: 'users',
        component: UserManagementView,
        meta: {
          access: 'admin',
          title: '用户管理',
          description: '系统管理员查看全体用户并管理学生、教师、专家权限位。',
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

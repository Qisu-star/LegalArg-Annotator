import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory } from 'vue-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { DEMO_PASSWORD, resetMockAuthState } from '@/api/mockAuth'
import { useSessionStore } from '@/stores/session'
import { createAppRouter } from './index'

let router: ReturnType<typeof createAppRouter>

async function loginAs(id: string) {
  const session = useSessionStore()
  await session.login(id, DEMO_PASSWORD)
}

beforeEach(async () => {
  resetMockAuthState()
  setActivePinia(createPinia())
  router = createAppRouter(createMemoryHistory())
  await router.push('/login')
  await router.isReady()
})

describe('路由守卫（Spec 001 AC-04–07、AC-10）', () => {
  it('未登录访问受保护页面回到登录页，并保留原目标', async () => {
    await router.push('/my-tasks')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/my-tasks')

    await router.push('/')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBeUndefined()
  })

  it('普通用户默认进入我的任务；可访问指南；不能访问管理页面或作业列表', async () => {
    await loginAs('user01')

    await router.push('/')
    expect(router.currentRoute.value.fullPath).toBe('/my-tasks')

    await router.push('/guides')
    expect(router.currentRoute.value.path).toBe('/guides')

    await router.push('/tasks/new')
    expect(router.currentRoute.value.path).toBe('/tasks/new')

    await router.push('/tasks')
    expect(router.currentRoute.value.path).toBe('/my-tasks')
    expect(router.currentRoute.value.query.accessDenied).toBe('1')

    await router.push('/users')
    expect(router.currentRoute.value.path).toBe('/my-tasks')
    expect(router.currentRoute.value.query.accessDenied).toBe('1')

    await router.push('/homework')
    expect(router.currentRoute.value.path).toBe('/my-tasks')
    expect(router.currentRoute.value.query.accessDenied).toBe('1')
  })

  it('教师可以进入作业列表，访问登录页回到默认入口', async () => {
    await loginAs('teacher01')
    await router.push('/homework')
    expect(router.currentRoute.value.path).toBe('/homework')

    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/my-tasks')
  })

  it('学生可以进入作业列表', async () => {
    await loginAs('student01')
    await router.push('/homework')
    expect(router.currentRoute.value.path).toBe('/homework')
  })

  it('普通用户可解析进入切割工作台路由', async () => {
    await loginAs('user01')
    await router.push('/my-tasks/01J0000000000000000000000001/cutting/01J0000000000000000000000002')
    expect(router.currentRoute.value.name).toBe('cutting-workbench')
    expect(router.currentRoute.value.params).toMatchObject({
      taskId: '01J0000000000000000000000001',
      docId: '01J0000000000000000000000002',
    })
  })

  it('普通用户可解析要素/关系/裁定/批注工作台路由', async () => {
    await loginAs('user01')
    const taskId = '01J0000000000000000000000001'
    const docId = '01J0000000000000000000000002'
    const adjudicationId = '01J0000000000000000000000003'

    await router.push(`/my-tasks/${taskId}/element/${docId}`)
    expect(router.currentRoute.value.name).toBe('element-workbench')
    expect(router.currentRoute.value.params).toMatchObject({ taskId, docId })

    await router.push(`/my-tasks/${taskId}/relation/${docId}`)
    expect(router.currentRoute.value.name).toBe('relation-workbench')
    expect(router.currentRoute.value.params).toMatchObject({ taskId, docId })

    await router.push(`/my-tasks/${taskId}/adjudicate/element/${docId}`)
    expect(router.currentRoute.value.name).toBe('adjudication-workbench')
    expect(router.currentRoute.value.params).toMatchObject({ taskId, stage: 'element', docId })

    await router.push(
      `/my-tasks/${taskId}/comments/${adjudicationId}?stage=element&docId=${docId}`,
    )
    expect(router.currentRoute.value.name).toBe('adjudication-comments')
    expect(router.currentRoute.value.params).toMatchObject({ taskId, adjudicationId })
    expect(router.currentRoute.value.query).toMatchObject({ stage: 'element', docId })
  })

  it('教师与学生可解析教学模板路由（发布、做作业、结果、统计、详情）', async () => {
    await loginAs('student01')
    await router.push('/homework/hw-element-1/do')
    expect(router.currentRoute.value.name).toBe('homework-do')
    expect(router.currentRoute.value.params).toMatchObject({ homeworkId: 'hw-element-1' })
    await router.push('/homework/hw-relation-1/result')
    expect(router.currentRoute.value.name).toBe('homework-result')

    await loginAs('teacher01')
    await router.push('/homework/new')
    expect(router.currentRoute.value.name).toBe('homework-publish')
    await router.push('/homework/hw-element-1/stats')
    expect(router.currentRoute.value.name).toBe('homework-stats')
    await router.push('/homework/hw-relation-1')
    expect(router.currentRoute.value.name).toBe('homework-detail')
  })

  it('仅有专家权限位的用户不能进入作业列表', async () => {
    await loginAs('expert01')
    await router.push('/homework')
    expect(router.currentRoute.value.path).toBe('/my-tasks')
    expect(router.currentRoute.value.query.accessDenied).toBe('1')
  })

  it('管理员默认进入任务管理；可访问指南与用户管理；不能访问我的任务或作业列表', async () => {
    await loginAs('admin')

    await router.push('/')
    expect(router.currentRoute.value.fullPath).toBe('/tasks')

    await router.push('/guides')
    expect(router.currentRoute.value.path).toBe('/guides')

    await router.push('/users')
    expect(router.currentRoute.value.path).toBe('/users')

    await router.push('/tasks/new')
    expect(router.currentRoute.value.path).toBe('/tasks')
    expect(router.currentRoute.value.query.accessDenied).toBe('1')

    await router.push('/my-tasks')
    expect(router.currentRoute.value.path).toBe('/tasks')
    expect(router.currentRoute.value.query.accessDenied).toBe('1')

    await router.push('/homework')
    expect(router.currentRoute.value.path).toBe('/tasks')
    expect(router.currentRoute.value.query.accessDenied).toBe('1')
  })

  it('已登录用户访问登录/注册页会回到默认入口', async () => {
    await loginAs('teacher01')
    await router.push('/guides')
    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/my-tasks')

    await router.push('/guides')
    await router.push('/register')
    expect(router.currentRoute.value.path).toBe('/my-tasks')
  })

  it('退出后重新访问受保护页面会要求重新登录', async () => {
    await loginAs('admin')
    await router.push('/users')
    expect(router.currentRoute.value.path).toBe('/users')

    const session = useSessionStore()
    await session.logout()
    await router.push('/tasks')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/tasks')
  })
})

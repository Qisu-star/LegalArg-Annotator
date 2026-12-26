import { describe, expect, it } from 'vitest'
import type { AuthUser } from '@/api/types'
import { canAccess, defaultPathFor, getNavItems, roleTagsFor } from './access'

const ulid = (n: number) => `01J${'0'.repeat(22)}${n}`
const normal: AuthUser = { id: ulid(1), username: 'user01', accountType: 'normal', permissions: [] }
const teacher: AuthUser = { id: ulid(2), username: 'teacher01', accountType: 'normal', permissions: ['teacher'] }
const student: AuthUser = { id: ulid(3), username: 'student01', accountType: 'normal', permissions: ['student'] }
const expert: AuthUser = { id: ulid(4), username: 'expert01', accountType: 'normal', permissions: ['expert'] }
const teacherExpert: AuthUser = {
  id: ulid(5),
  username: 'teacher02',
  accountType: 'normal',
  permissions: ['teacher', 'expert'],
}
const admin: AuthUser = { id: ulid(6), username: 'admin', accountType: 'admin', permissions: [] }

describe('navigation access rules', () => {
  it('普通用户只有我的任务与指南列表', () => {
    expect(getNavItems(normal).map((item) => item.label)).toEqual(['我的任务', '指南列表'])
  })

  it('教师或学生增加作业列表，专家权限本身不增加', () => {
    expect(getNavItems(teacher).map((item) => item.label)).toEqual(['我的任务', '指南列表', '作业列表'])
    expect(getNavItems(student).map((item) => item.label)).toEqual(['我的任务', '指南列表', '作业列表'])
    expect(getNavItems(expert).map((item) => item.label)).toEqual(['我的任务', '指南列表'])
    expect(getNavItems(teacherExpert).map((item) => item.label)).toEqual(['我的任务', '指南列表', '作业列表'])
  })

  it('管理员只出现任务管理、指南列表、用户管理', () => {
    expect(getNavItems(admin).map((item) => item.label)).toEqual(['任务管理', '指南列表', '用户管理'])
  })

  it('默认入口按账号类型区分', () => {
    expect(defaultPathFor(normal)).toBe('/my-tasks')
    expect(defaultPathFor(teacher)).toBe('/my-tasks')
    expect(defaultPathFor(admin)).toBe('/tasks')
  })

  it('路由访问规则：管理员与普通用户互相隔离，作业列表只给 teaching 权限位', () => {
    expect(canAccess(normal, 'normal')).toBe(true)
    expect(canAccess(normal, 'admin')).toBe(false)
    expect(canAccess(admin, 'admin')).toBe(true)
    expect(canAccess(admin, 'normal')).toBe(false)
    expect(canAccess(normal, 'teaching')).toBe(false)
    expect(canAccess(expert, 'teaching')).toBe(false)
    expect(canAccess(teacher, 'teaching')).toBe(true)
    expect(canAccess(student, 'teaching')).toBe(true)
    expect(canAccess(admin, 'any')).toBe(true)
    expect(canAccess(normal, 'any')).toBe(true)
  })

  it('账号区标签区分普通用户与权限位', () => {
    expect(roleTagsFor(normal)).toEqual(['普通用户'])
    expect(roleTagsFor(teacherExpert)).toEqual(['普通用户', '教师', '专家'])
    expect(roleTagsFor(admin)).toEqual(['系统管理员'])
  })
})

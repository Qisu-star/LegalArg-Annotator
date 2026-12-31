import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import GuideManagementView from './GuideManagementView.vue'
import * as guidesApi from '@/api/guides'
import type { GuideDetail, GuideSummary } from '@/api/guides'
import { DEMO_PASSWORD, resetMockAuthState } from '@/api/mockAuth'
import { useSessionStore } from '@/stores/session'

vi.mock('@/api/guides', () => ({
  listGuides: vi.fn(),
  getGuide: vi.fn(),
  extractGuideTags: vi.fn(),
  publishGuide: vi.fn(),
}))

const seedGuides: GuideSummary[] = [
  { id: '01J0000000000000000000000101', name: '法律论证结构标注指南', version: 'v1.2', used: true, createdBy: 'admin', createdAt: '2026-12-20T10:00:00', summary: '标注口径总则。' },
  { id: '01J0000000000000000000000102', name: '裁判文书说理要素标签手册', version: 'v0.9', used: false, createdBy: 'admin', createdAt: '2026-12-23T15:30:00', summary: '面向命题要素的标签速查。' },
]

const seedDetail: GuideDetail = {
  ...seedGuides[0],
  content: '一、标注对象\n以裁判文书裁判理由部分为对象。',
  tags: ['命题要素', '支持（S）'],
}

let wrapper: VueWrapper | null = null

beforeEach(() => {
  resetMockAuthState()
  setActivePinia(createPinia())
  vi.mocked(guidesApi.listGuides).mockReset()
  vi.mocked(guidesApi.listGuides).mockResolvedValue([...seedGuides])
  vi.mocked(guidesApi.getGuide).mockReset()
  vi.mocked(guidesApi.getGuide).mockResolvedValue({ ...seedDetail })
  vi.mocked(guidesApi.extractGuideTags).mockReset()
  vi.mocked(guidesApi.extractGuideTags).mockResolvedValue(['支持（S）', '反对（A）'])
  vi.mocked(guidesApi.publishGuide).mockReset()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

async function loginAs(username: string) {
  await useSessionStore().login(username, DEMO_PASSWORD)
}

describe('GuideManagementView（Spec 003 接线）', () => {
  it('登录用户查看列表并拉取全文/标签详情', async () => {
    await loginAs('user01')
    wrapper = mount(GuideManagementView)
    await flushPromises()

    expect(wrapper.findAll('.guide-list-item')).toHaveLength(2)
    expect(guidesApi.getGuide).toHaveBeenCalled()
    expect(wrapper.get('.guide-detail').text()).toContain('指南全文')
    expect(wrapper.text()).not.toContain('导入指南')
  })

  it('管理员可提取标签并发布新指南', async () => {
    await loginAs('admin')
    vi.mocked(guidesApi.publishGuide).mockResolvedValue({
      id: '01J0000000000000000000000103',
      name: '课堂练习指南',
      version: 'v1.0',
      used: false,
      createdBy: 'admin',
      createdAt: '2026-12-27T10:00:00',
      summary: 's',
      content: 'c',
      tags: ['t'],
    })
    wrapper = mount(GuideManagementView, { attachTo: document.body })
    await flushPromises()

    await wrapper.findAll('button').find((button) => button.text().includes('导入指南'))!.trigger('click')
    const form = wrapper.get('.guide-import')
    const textInputs = form.findAll('input[type="text"]')
    await textInputs[0].setValue('课堂练习指南')
    await textInputs[1].setValue('v1.0')
    const textareas = form.findAll('textarea')
    await textareas[0].setValue('本指南说明关系标注与命题标注。')
    await form.findAll('button').find((button) => button.text().includes('提取标签体系'))!.trigger('click')
    await flushPromises()
    expect((textareas[1].element as HTMLTextAreaElement).value).toContain('支持（S）')

    await form.findAll('button').find((button) => button.text().includes('确认发布'))!.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('已发布《课堂练习指南》v1.0。')
  })

  it('加载中显示加载状态', async () => {
    await loginAs('user01')
    vi.mocked(guidesApi.listGuides).mockImplementation(() => new Promise(() => {}))
    wrapper = mount(GuideManagementView)
    await flushPromises()

    expect(wrapper.text()).toContain('正在加载指南列表')
  })

  it('空结果显示空状态说明', async () => {
    await loginAs('user01')
    vi.mocked(guidesApi.listGuides).mockResolvedValue([])
    wrapper = mount(GuideManagementView)
    await flushPromises()

    expect(wrapper.text()).toContain('暂无指南')
    expect(wrapper.findAll('.guide-list-item')).toHaveLength(0)
  })

  it('加载失败显示错误与重试', async () => {
    await loginAs('user01')
    vi.mocked(guidesApi.listGuides).mockRejectedValueOnce(new Error('指南服务暂不可用'))
    wrapper = mount(GuideManagementView)
    await flushPromises()

    expect(wrapper.text()).toContain('指南加载失败')
    expect(wrapper.text()).toContain('指南服务暂不可用')
    expect(wrapper.findAll('.guide-list-item')).toHaveLength(0)
  })
})

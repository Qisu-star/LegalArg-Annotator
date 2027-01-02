import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError } from '@/api/errors'
import { listAdjudicationComments } from '@/api/adjudications'
import { useSessionStore } from '@/stores/session'
import AdjudicationCommentsView from './AdjudicationCommentsView.vue'

vi.mock('@/api/adjudications', () => ({ listAdjudicationComments: vi.fn() }))
vi.mock('@/api/annotations', () => ({ getElementMine: vi.fn(), getRelationMine: vi.fn() }))
const mockListComments = vi.mocked(listAdjudicationComments)

let wrapper: VueWrapper | null = null
let router: Router

beforeEach(async () => {
  setActivePinia(createPinia())
  const session = useSessionStore()
  session.accessToken = 'test-token'
  session.user = {
    id: 'U-ANNOTATOR',
    username: 'annotator01',
    displayName: '标注员一',
    accountType: 'normal',
    permissions: ['annotator'] as never,
  }
  mockListComments.mockReset()
  const { getElementMine, getRelationMine } = await import('@/api/annotations')
  vi.mocked(getElementMine).mockReset().mockRejectedValue(new Error('skip target label mapping'))
  vi.mocked(getRelationMine).mockReset().mockRejectedValue(new Error('skip target label mapping'))
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/my-tasks', name: 'my-tasks', component: { template: '<div />' } },
    ],
  })
  await router.push('/my-tasks?stage=relation&docId=D1')
  await router.isReady()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.clearAllMocks()
})

async function mountView() {
  return mount(AdjudicationCommentsView, {
    props: { taskId: 'T1', adjudicationId: 'ADJ1' },
    global: { plugins: [router] },
  })
}

describe('AdjudicationCommentsView（011 打回批注）', () => {
  it('展示被打回标注员可见的批注、目标与作者时间', async () => {
    mockListComments.mockResolvedValue({
      adjudicationId: 'ADJ1',
      comments: [
        {
          id: 'C1',
          targetType: 'version',
          targetRef: 'V1',
          text: '请整体复核要素边界',
          authorId: 'ADJ-U',
          authorName: '裁定者',
          createdAt: '2027-01-02T12:00:00',
        },
        {
          id: 'C2',
          targetType: 'element',
          targetRef: 'E2',
          text: 'P2 缺少二级子类型',
          authorId: 'ADJ-U',
          authorName: '裁定者',
          createdAt: '2027-01-02T12:01:00',
        },
      ],
    })
    wrapper = await mountView()
    await flushPromises()

    expect(mockListComments).toHaveBeenCalledWith('ADJ1', 'test-token')
    expect(wrapper.text()).toContain('打回批注')
    expect(wrapper.text()).toContain('关系阶段')
    expect(wrapper.text()).toContain('已打回（待重新标注）')
    expect(wrapper.text()).toContain('批注列表（2 条）')
    const items = wrapper.findAll('[data-testid="comment-list"] li')
    expect(items).toHaveLength(2)
    expect(items[0].attributes('data-target-type')).toBe('version')
    expect(items[0].attributes('data-target-ref')).toBe('V1')
    expect(items[0].text()).toContain('整份结果')
    expect(items[0].text()).toContain('请整体复核要素边界')
    expect(items[0].text()).toContain('裁定者')
    expect(items[0].text()).toContain('2027-01-02 12:00')
    expect(items[1].text()).toContain('要素')
    expect(items[1].text()).toContain('P2 缺少二级子类型')
    expect(wrapper.text()).toContain('返回我的任务重新标注')
  })

  it('打回未附批注时显示明确空态而不是错误', async () => {
    mockListComments.mockResolvedValue({ adjudicationId: 'ADJ1', comments: [] })
    wrapper = await mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('本次打回未附批注')
    expect(wrapper.find('[data-testid="comment-list"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('批注加载失败')
  })

  it('要素批注目标映射为 Pn，便于标注员定位', async () => {
    await router.push('/my-tasks?stage=element&docId=D1')
    await router.isReady()
    const { getElementMine } = await import('@/api/annotations')
    vi.mocked(getElementMine).mockResolvedValueOnce({
      elements: [{ key: 'E2', seq: 2, start: 2, end: 4 }],
    } as never)
    mockListComments.mockResolvedValue({
      adjudicationId: 'ADJ1',
      comments: [
        {
          id: 'C1',
          targetType: 'element',
          targetRef: 'E2',
          text: '请复核此要素标签',
          authorId: 'ADJ-U',
          authorName: '裁定者',
          createdAt: '2027-01-02T12:00:00',
        },
      ],
    })
    wrapper = await mountView()
    await flushPromises()
    await flushPromises()

    expect(getElementMine).toHaveBeenCalledWith('T1', 'D1', 'test-token')
    expect(wrapper.get('[data-testid="comment-list"]').text()).toContain('P2（E2）')
    expect(wrapper.text()).toContain('要素阶段')
  })

  it('无权限时显示错误并可重试成功', async () => {
    mockListComments.mockRejectedValueOnce(
      new ApiRequestError(403, 'FORBIDDEN', '无权查看该记录的批注'),
    )
    wrapper = await mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('批注加载失败')
    expect(wrapper.text()).toContain('当前账号无权查看这条裁定记录的批注')
    expect(wrapper.text()).not.toContain('本次打回未附批注')

    mockListComments.mockResolvedValueOnce({
      adjudicationId: 'ADJ1',
      comments: [
        {
          id: 'C1',
          targetType: 'unit',
          targetRef: 'K1',
          text: '请复核该切割单元',
          authorId: 'ADJ-U',
          authorName: '裁定者',
          createdAt: '2027-01-02T12:00:00',
        },
      ],
    })
    const retryButton = wrapper
      .findAll('button')
      .find((button) => button.text().includes('重新加载'))
    expect(retryButton).toBeTruthy()
    await retryButton!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('请复核该切割单元')
  })
})

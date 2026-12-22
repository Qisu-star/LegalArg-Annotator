import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getHealth } from '@/api/client'
import HomeView from './HomeView.vue'

vi.mock('@/api/client', () => ({
  getHealth: vi.fn(),
}))

const mockedGetHealth = vi.mocked(getHealth)

describe('HomeView', () => {
  beforeEach(() => {
    mockedGetHealth.mockReset()
  })

  it('renders the product baseline and reports a healthy backend', async () => {
    mockedGetHealth.mockResolvedValue({
      status: 'ok',
      service: 'legalarg-annotator',
      timestamp: '2026-12-22T05:00:00Z',
    })

    const wrapper = mount(HomeView)
    expect(wrapper.text()).toContain('LegalArg')
    expect(wrapper.text()).toContain('工程基线')
    await flushPromises()

    expect(mockedGetHealth).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-testid="health-state"]').text()).toContain('服务正常')
    expect(wrapper.get('[data-testid="health-state"]').text()).toContain('legalarg-annotator')
  })

  it('shows an error state and lets the user retry', async () => {
    mockedGetHealth.mockRejectedValueOnce(new Error('健康检查请求失败'))
    mockedGetHealth.mockResolvedValueOnce({
      status: 'ok',
      service: 'legalarg-annotator',
      timestamp: '2026-12-22T05:00:00Z',
    })

    const wrapper = mount(HomeView)
    await flushPromises()

    expect(wrapper.get('[data-testid="health-state"]').text()).toContain('无法连接后端')
    await wrapper.get('[data-testid="retry-health"]').trigger('click')
    await flushPromises()

    expect(mockedGetHealth).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-testid="health-state"]').text()).toContain('服务正常')
  })
})

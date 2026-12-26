import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AnnotatedText from './AnnotatedText.vue'

describe('AnnotatedText（006/007 工作台组件准备）', () => {
  const text = '甲乙丙丁戊己'
  const units = [
    { id: 'unit-a', start: 0, end: 2 },
    { id: 'unit-b', start: 4, end: 6 },
  ]

  it('按偏移渲染切割单元与未覆盖的原文，序号按原文顺序生成', () => {
    const wrapper = mount(AnnotatedText, { props: { text, units } })

    expect(wrapper.findAll('.annotated-unit')).toHaveLength(2)
    expect(wrapper.findAll('.annotated-unit').map((unit) => unit.text())).toEqual(['P1甲乙', 'P2戊己'])
    expect(wrapper.text()).toContain('丙丁')
  })

  it('点击单元发出 select，并标记当前选中单元', async () => {
    const wrapper = mount(AnnotatedText, { props: { text, units, selectedId: 'unit-b' } })

    const buttons = wrapper.findAll('.annotated-unit')
    expect(buttons[0].attributes('aria-pressed')).toBe('false')
    expect(buttons[1].attributes('aria-pressed')).toBe('true')
    expect(buttons[1].classes()).toContain('is-selected')

    await buttons[0].trigger('click')
    expect(wrapper.emitted('select')).toEqual([['unit-a']])
  })

  it('只读状态禁用单元交互，非法/重叠单元被安全忽略', () => {
    const wrapper = mount(AnnotatedText, {
      props: {
        text,
        units: [
          { id: 'ok', start: 0, end: 2 },
          { id: 'overlap', start: 1, end: 4 },
          { id: 'out-of-range', start: 5, end: 99 },
        ],
        interactive: false,
      },
    })

    const buttons = wrapper.findAll('.annotated-unit')
    expect(buttons).toHaveLength(1)
    expect(buttons[0].attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('丙丁戊己')
  })
})

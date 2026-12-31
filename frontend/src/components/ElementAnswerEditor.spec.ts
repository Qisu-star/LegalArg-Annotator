import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ElementAnswerEditor from './ElementAnswerEditor.vue'
import type { TeachingElement } from '@/domain/teaching'
import { TEACHING_DOCUMENT, TEACHING_SEGMENTS } from '@/mocks/teaching'

function mountEditor(elements: TeachingElement[] = [], readonly = false) {
  return mount(ElementAnswerEditor, {
    props: {
      segments: TEACHING_SEGMENTS,
      fullText: TEACHING_DOCUMENT.fullText,
      modelValue: elements,
      readonly,
    },
  })
}

describe('ElementAnswerEditor（014/015 教学模板）', () => {
  it('选择连续片段并选择 GM 子类型后添加要素', async () => {
    const w = mountEditor()
    await w.get('[data-segment-index="0"]').trigger('click')
    await w.get('[data-tag="GM"]').trigger('click')
    expect(w.find('[data-subtype="GM-L"]').exists()).toBe(true)
    expect(w.find('[data-subtype="GM-C"]').exists()).toBe(false)
    await w.get('[data-subtype="GM-L"]').trigger('click')
    await w.get('[data-testid="add-element"]').trigger('click')

    const emitted = w.emitted('update:modelValue')
    expect(emitted).toBeTruthy()
    const value = emitted![0][0] as TeachingElement[]
    expect(value).toHaveLength(1)
    expect(value[0]).toMatchObject({
      start: TEACHING_SEGMENTS[0].start,
      end: TEACHING_SEGMENTS[0].end,
      primaryTag: 'GM',
      subType: 'GM-L',
    })
  })

  it('GM/SM 缺子类型或与已选要素重叠时拒绝添加并提示', async () => {
    const w = mountEditor()
    await w.get('[data-segment-index="0"]').trigger('click')
    await w.get('[data-tag="SM"]').trigger('click')
    await w.get('[data-testid="add-element"]').trigger('click')
    expect(w.text()).toContain('GM、SM 必须选择对应的二级子类型')
    expect(w.emitted('update:modelValue')).toBeFalsy()

    const first = {
      key: 'existing',
      start: TEACHING_SEGMENTS[0].start,
      end: TEACHING_SEGMENTS[0].end,
      primaryTag: 'SF',
    }
    await w.setProps({ modelValue: [first] })
    await w.get('[data-tag="SF"]').trigger('click')
    await w.get('[data-testid="add-element"]').trigger('click')
    expect(w.text()).toContain('重叠')
    expect(w.emitted('update:modelValue')).toBeFalsy()
  })

  it('只读模式不显示添加/移除操作', () => {
    const elements = [
      {
        key: 'ref',
        start: TEACHING_SEGMENTS[0].start,
        end: TEACHING_SEGMENTS[0].end,
        primaryTag: 'GM',
        subType: 'GM-L',
      },
    ]
    const w = mountEditor(elements, true)
    expect(w.find('[data-testid="add-element"]').exists()).toBe(false)
    expect(w.find('[data-testid="remove-element"]').exists()).toBe(false)
    expect(w.text()).toContain('P1')
    expect(w.text()).toContain('GM-L')
  })
})

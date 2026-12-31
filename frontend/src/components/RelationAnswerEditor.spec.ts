import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import RelationAnswerEditor from './RelationAnswerEditor.vue'
import type { TeachingRelation } from '@/domain/teaching'
import {
  RELATION_ELEMENTS,
  RELATION_REFERENCE_ANSWER,
  TEACHING_DOCUMENT,
} from '@/mocks/teaching'

function mountEditor(relations: TeachingRelation[] = [], readonly = false) {
  return mount(RelationAnswerEditor, {
    props: {
      elements: RELATION_ELEMENTS,
      fullText: TEACHING_DOCUMENT.fullText,
      modelValue: relations,
      readonly,
    },
  })
}

describe('RelationAnswerEditor（009/014–016 教学模板）', () => {
  it('S 关系操作数不足时给出元数错误，补足后按顺序生成关系', async () => {
    const w = mountEditor()
    await w.get('[data-relation-kind="S"]').trigger('click')
    await w.get('[data-operand-id="element:p1"]').trigger('click')
    await w.get('[data-testid="add-relation"]').trigger('click')
    expect(w.text()).toContain('需要恰好 2 个操作数')
    expect(w.emitted('update:modelValue')).toBeFalsy()

    await w.get('[data-operand-id="element:p2"]').trigger('click')
    await w.get('[data-testid="add-relation"]').trigger('click')
    const value = w.emitted('update:modelValue')![0][0] as TeachingRelation[]
    expect(value).toHaveLength(1)
    expect(value[0]).toMatchObject({
      kind: 'S',
      operands: [
        { kind: 'element', key: 'p1' },
        { kind: 'element', key: 'p2' },
      ],
    })
  })

  it('已建关系可作为嵌套操作数，展示保留录入顺序的表达式', async () => {
    const initial = RELATION_REFERENCE_ANSWER.relations
    const w = mountEditor(initial)
    expect(w.text()).toContain('S(P3, P2)')
    expect(w.find('[data-operand-id="relation:ref-r1"]').exists()).toBe(true)
  })

  it('只读模式不显示关系建立表单与移除按钮', () => {
    const w = mountEditor(RELATION_REFERENCE_ANSWER.relations, true)
    expect(w.find('[data-testid="add-relation"]').exists()).toBe(false)
    expect(w.find('[data-testid="remove-relation"]').exists()).toBe(false)
    expect(w.text()).toContain('可用要素')
  })
})

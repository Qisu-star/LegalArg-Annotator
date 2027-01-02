import { describe, expect, it } from 'vitest'
import {
  buildNormalizedRelationExpressions,
  buildPrecutSegments,
  buildRelationExpressions,
  formatPercent,
  RELATION_RULES,
  scoreElementAnswer,
  scoreRelationAnswer,
  SUB_TYPES,
  type TeachingDocument,
  type TeachingElement,
  type TeachingRelation,
} from './teaching'

const doc: TeachingDocument = {
  name: '测试文书',
  fullText: '开头。依法成立的合同，自成立时生效。当事人应当履行义务；否则承担违约责任。',
  reasoningStart: 3,
  reasoningEnd: 37,
  precutBoundaries: [18, 28],
}

describe('teaching domain（014–016 模板口径）', () => {
  it('标签体系：GM/SM 子类型与关系元数符合指南 v1.2', () => {
    expect(SUB_TYPES.GM.map((tag) => tag.code)).toEqual(['GM-L', 'GM-I', 'GM-U', 'GM-M', 'GM-O'])
    expect(SUB_TYPES.SM.map((tag) => tag.code)).toEqual(['SM', 'SM-C'])
    expect(Object.values(SUB_TYPES).flat().some((tag) => tag.code === 'GM-C')).toBe(false)
    expect(RELATION_RULES.S).toMatchObject({ exact: 2, ordered: true })
    expect(RELATION_RULES.A).toMatchObject({ exact: 2, ordered: true })
    expect(RELATION_RULES.M).toMatchObject({ exact: 2, ordered: true })
    expect(RELATION_RULES.J).toMatchObject({ min: 2, ordered: false })
    expect(RELATION_RULES.I).toMatchObject({ min: 2, ordered: false })
  })

  it('按预切边界生成连续片段且不包含范围外内容', () => {
    const segments = buildPrecutSegments(doc)
    expect(segments.map((segment) => segment.text)).toEqual([
      '依法成立的合同，自成立时生效。',
      '当事人应当履行义务；',
      '否则承担违约责任。',
    ])
    expect(segments[0].start).toBe(3)
    expect(segments[2].end).toBe(37)
  })

  it('关系表达式保留录入顺序，规范化对 J/I 递归排序', () => {
    const elements: TeachingElement[] = [
      { key: 'e1', start: 3, end: 15, primaryTag: 'GM', subType: 'GM-L' },
      { key: 'e2', start: 15, end: 27, primaryTag: 'GM', subType: 'GM-L' },
      { key: 'e3', start: 27, end: 32, primaryTag: 'SM', subType: 'SM' },
    ]
    const relations: TeachingRelation[] = [
      { key: 'r1', kind: 'J', operands: [{ kind: 'element', key: 'e3' }, { kind: 'element', key: 'e1' }] },
      { key: 'r2', kind: 'S', operands: [{ kind: 'relation', key: 'r1' }, { kind: 'element', key: 'e2' }] },
    ]
    expect(buildRelationExpressions(relations, elements).get('r2')).toBe('S(J(P3, P1), P2)')
    expect(buildNormalizedRelationExpressions(relations, elements).get('r2')).toBe('S(J(P1, P3), P2)')
  })

  it('规范化按最小要素序号排序：P2 在 P10 前，同序号时按规范化表达式稳定排序', () => {
    const elements: TeachingElement[] = Array.from({ length: 10 }, (_, index) => ({
      key: `e${index + 1}`,
      start: index,
      end: index + 1,
      primaryTag: 'GF',
    }))
    const relations: TeachingRelation[] = [
      { key: 'r1', kind: 'J', operands: [{ kind: 'element', key: 'e10' }, { kind: 'element', key: 'e2' }] },
      { key: 'r2', kind: 'J', operands: [{ kind: 'element', key: 'e3' }, { kind: 'element', key: 'e1' }] },
      { key: 'r3', kind: 'J', operands: [{ kind: 'relation', key: 'r1' }, { kind: 'relation', key: 'r2' }] },
      { key: 'a1', kind: 'J', operands: [{ kind: 'element', key: 'e1' }, { kind: 'element', key: 'e2' }] },
      { key: 'a2', kind: 'S', operands: [{ kind: 'element', key: 'e1' }, { kind: 'element', key: 'e3' }] },
      { key: 'a3', kind: 'J', operands: [{ kind: 'relation', key: 'a2' }, { kind: 'relation', key: 'a1' }] },
    ]
    const normalized = buildNormalizedRelationExpressions(relations, elements)
    expect(normalized.get('r1')).toBe('J(P2, P10)')
    expect(normalized.get('r2')).toBe('J(P1, P3)')
    expect(normalized.get('r3')).toBe('J(J(P1, P3), J(P2, P10))')
    expect(normalized.get('a3')).toBe('J(J(P1, P2), S(P1, P3))')
  })

  it('命题正确率按当前 015 口径：1 个一致 + 1 个多出，参考 2 个 → 0.3333', () => {
    const reference = {
      elements: [
        { key: 'r1', start: 3, end: 15, primaryTag: 'GM', subType: 'GM-L' },
        { key: 'r2', start: 27, end: 32, primaryTag: 'SM', subType: 'SM' },
      ],
      relations: [],
    }
    const student = {
      elements: [
        reference.elements[0],
        { key: 's2', start: 15, end: 27, primaryTag: 'SF' },
      ],
      relations: [],
    }
    expect(scoreElementAnswer(reference, student)).toBe(0.3333)
    expect(scoreElementAnswer({ elements: [], relations: [] }, { elements: [], relations: [] })).toBe(1)
  })

  it('关系正确率按规范化表达式集合的 Jaccard，空集边界符合 015', () => {
    const elements: TeachingElement[] = [
      { key: 'e1', start: 3, end: 15, primaryTag: 'GM', subType: 'GM-L' },
      { key: 'e2', start: 15, end: 27, primaryTag: 'GM', subType: 'GM-L' },
    ]
    const reference = {
      elements,
      relations: [
        { key: 'r1', kind: 'J', operands: [{ kind: 'element', key: 'e2' }, { kind: 'element', key: 'e1' }] },
        { key: 'r2', kind: 'S', operands: [{ kind: 'element', key: 'e1' }, { kind: 'element', key: 'e2' }] },
      ] satisfies TeachingRelation[],
    }
    const student = {
      elements,
      relations: [
        { key: 's1', kind: 'J', operands: [{ kind: 'element', key: 'e1' }, { kind: 'element', key: 'e2' }] },
        { key: 's2', kind: 'A', operands: [{ kind: 'element', key: 'e1' }, { kind: 'element', key: 'e2' }] },
      ] satisfies TeachingRelation[],
    }
    expect(scoreRelationAnswer(reference, student)).toBe(0.3333)
    expect(scoreRelationAnswer({ elements: [], relations: [] }, { elements: [], relations: [] })).toBe(1)
    expect(scoreRelationAnswer({ elements, relations: [] }, student)).toBe(0)
  })

  it('正确率展示一位小数并处理空值', () => {
    expect(formatPercent(0.3333)).toBe('33.3%')
    expect(formatPercent(0.75)).toBe('75%')
    expect(formatPercent(1)).toBe('100%')
    expect(formatPercent(null)).toBe('—')
  })
})

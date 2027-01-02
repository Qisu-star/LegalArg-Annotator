import { describe, expect, it } from 'vitest'
import {
  allowedSubTypes,
  buildElementDraftPayload,
  buildElementSubmitPayload,
  cascadeDeleteKeys,
  countElementStates,
  elementTagLabel,
  labelsForSelection,
  nextRelationKey,
  normalizedRelationExpressions,
  relationDependents,
  relationDisplayList,
  relationExpressions,
  validateElementAssignments,
  validateRelations,
  type AnnotationRelation,
  type ElementAssignmentInput,
  type StageElement,
} from './annotation'

const elements: Array<Pick<StageElement, 'key' | 'seq'>> = [
  { key: 'E1', seq: 1 },
  { key: 'E2', seq: 2 },
  { key: 'E3', seq: 3 },
]

describe('annotation 标签目录与要素校验（008）', () => {
  it('二级子类型跟随一级标签，GM/SM 之外没有子类型', () => {
    expect(allowedSubTypes('GM')).toEqual(['GM-L', 'GM-I', 'GM-U', 'GM-M', 'GM-O'])
    expect(allowedSubTypes('SM')).toEqual(['SM', 'SM-C'])
    expect(allowedSubTypes('GF')).toEqual([])
    expect(allowedSubTypes(null)).toEqual([])
    expect(labelsForSelection('GM', 'SM-C')).toEqual({ primaryTag: 'GM', subType: null })
    expect(labelsForSelection('SM', 'SM-C')).toEqual({ primaryTag: 'SM', subType: 'SM-C' })
    expect(labelsForSelection('IS', 'GM-L')).toEqual({ primaryTag: 'IS', subType: null })
    expect(labelsForSelection(null, 'GM-L')).toEqual({ primaryTag: null, subType: null })
    expect(elementTagLabel('GM', 'GM-L')).toContain('GM-L')
    expect(elementTagLabel('GM', null)).toContain('缺少子类型')
    expect(elementTagLabel(null, null)).toBe('待分配')
  })

  it('草稿允许待分配/缺子类型，提交要求完整；非法组合与未知标签被拒绝', () => {
    const partial: ElementAssignmentInput[] = [
      { key: 'E1', primaryTag: 'GM', subType: null },
      { key: 'E2', primaryTag: null, subType: null },
      { key: 'E3', primaryTag: 'IS', subType: null },
    ]
    expect(validateElementAssignments(partial, elements, 'draft')).toEqual([])
    const submitIssues = validateElementAssignments(partial, elements, 'submit')
    expect(submitIssues.map((issue) => issue.message).join('；')).toContain('P1')
    expect(submitIssues.map((issue) => issue.message).join('；')).toContain('P2')

    const illegal: ElementAssignmentInput[] = [
      { key: 'E1', primaryTag: 'GM', subType: 'SM-C' },
      { key: 'E2', primaryTag: 'IS', subType: 'GM-L' },
      { key: 'E3', primaryTag: 'XX' as never, subType: null },
      { key: 'E9', primaryTag: 'IS', subType: null },
    ]
    const illegalMessages = validateElementAssignments(illegal, elements, 'draft')
      .map((issue) => issue.message)
      .join('；')
    expect(illegalMessages).toContain('不适用于一级标签 GM')
    expect(illegalMessages).toContain('不允许二级子类型')
    expect(illegalMessages).toContain('未知一级标签')
    expect(illegalMessages).toContain('未知要素 E9')

    const missingMessages = validateElementAssignments(
      [{ key: 'E1', primaryTag: 'IS', subType: null }],
      elements,
      'draft',
    )
      .map((issue) => issue.message)
      .join('；')
    expect(missingMessages).toContain('P2 缺少标签分配记录')
    expect(missingMessages).toContain('P3 缺少标签分配记录')

    const subTypeWithoutPrimary = validateElementAssignments(
      [{ key: 'E1', primaryTag: null, subType: 'GM-L' }],
      elements,
      'draft',
    ).map((issue) => issue.message)
    expect(subTypeWithoutPrimary.join('；')).toContain('不能填写二级子类型')
  })

  it('统计与载荷按统一要素顺序构造，草稿允许 null，提交为完整合法标签', () => {
    const assignments: ElementAssignmentInput[] = [
      { key: 'E3', primaryTag: 'IS', subType: null },
      { key: 'E1', primaryTag: 'GM', subType: 'GM-L' },
      { key: 'E2', primaryTag: 'SM', subType: null },
    ]
    expect(countElementStates(assignments)).toEqual({ annotated: 2, incomplete: 1, unassigned: 0 })
    expect(buildElementDraftPayload(elements, assignments)).toEqual([
      { key: 'E1', primaryTag: 'GM', subType: 'GM-L' },
      { key: 'E2', primaryTag: 'SM', subType: null },
      { key: 'E3', primaryTag: 'IS', subType: null },
    ])
    expect(buildElementSubmitPayload(elements, assignments)).toEqual([
      { key: 'E1', primaryTag: 'GM', subType: 'GM-L' },
      { key: 'E2', primaryTag: 'SM', subType: null },
      { key: 'E3', primaryTag: 'IS', subType: null },
    ])
    const draftWithNull = buildElementDraftPayload(elements, [
      { key: 'E1', primaryTag: null, subType: null },
      { key: 'E2', primaryTag: null, subType: null },
    ])
    expect(draftWithNull).toHaveLength(3)
    expect(draftWithNull.every((item) => item.primaryTag === null && item.subType === null)).toBe(true)
  })
})

describe('annotation 关系规则（009）', () => {
  const relation = (
    key: string,
    kind: AnnotationRelation['kind'],
    operands: AnnotationRelation['operands'],
  ): AnnotationRelation => ({ key, kind, operands })

  it('表达式保留录入顺序、按 seq 派生 P 序号；J/I 规范化递归排序', () => {
    const eight = Array.from({ length: 8 }, (_, index) => ({ key: `K${index + 1}`, seq: index + 1 }))
    const relations: AnnotationRelation[] = [
      relation('R1', 'J', [
        { kind: 'element', key: 'K8' },
        { kind: 'element', key: 'K6' },
      ]),
      relation('R2', 'S', [
        { kind: 'relation', key: 'R1' },
        { kind: 'element', key: 'K2' },
      ]),
    ]
    expect(relationExpressions(relations, eight).get('R1')).toBe('J(P8, P6)')
    expect(normalizedRelationExpressions(relations, eight).get('R1')).toBe('J(P6, P8)')
    expect(relationExpressions(relations, eight).get('R2')).toBe('S(J(P8, P6), P2)')
    expect(normalizedRelationExpressions(relations, eight).get('R2')).toBe('S(J(P6, P8), P2)')

    const displays = relationDisplayList(relations, eight)
    expect(displays[0]).toMatchObject({
      key: 'R1',
      kindName: '组合',
      expression: 'J(P8, P6)',
      normalized: 'J(P6, P8)',
    })
  })

  it('校验元数、重复操作数、悬空/前向引用与非法类型', () => {
    const ok = [
      relation('R1', 'S', [
        { kind: 'element', key: 'E1' },
        { kind: 'element', key: 'E2' },
      ]),
      relation('R2', 'M', [
        { kind: 'relation', key: 'R1' },
        { kind: 'element', key: 'E3' },
      ]),
      relation('R3', 'J', [
        { kind: 'element', key: 'E1' },
        { kind: 'element', key: 'E2' },
        { kind: 'element', key: 'E3' },
      ]),
    ]
    expect(validateRelations(ok, elements)).toEqual([])

    const bad = [
      relation('R1', 'S', [{ kind: 'element', key: 'E1' }]),
      relation('R2', 'J', [{ kind: 'element', key: 'E1' }]),
      relation('R3', 'A', [
        { kind: 'element', key: 'E1' },
        { kind: 'element', key: 'E1' },
      ]),
      relation('R4', 'I', [
        { kind: 'element', key: 'E1' },
        { kind: 'element', key: 'E9' },
      ]),
      relation('R5', 'S', [
        { kind: 'relation', key: 'R9' },
        { kind: 'element', key: 'E2' },
      ]),
      relation('R6', 'S', [
        { kind: 'relation', key: 'R6' },
        { kind: 'element', key: 'E2' },
      ]),
      relation('R6', 'S', [
        { kind: 'element', key: 'E1' },
        { kind: 'element', key: 'E2' },
      ]),
      relation('R7', 'X' as never, [
        { kind: 'element', key: 'E1' },
        { kind: 'element', key: 'E2' },
      ]),
    ]
    const messages = validateRelations(bad, elements).join('；')
    expect(messages).toContain('S 必须恰好有 2 个操作数')
    expect(messages).toContain('J 至少需要 2 个操作数')
    expect(messages).toContain('操作数重复')
    expect(messages).toContain('引用了不存在的要素：E9')
    expect(messages).toContain('只能引用在本关系之前已建立的关系：R9')
    expect(messages).toContain('只能引用在本关系之前已建立的关系：R6')
    expect(messages).toContain('标识重复')
    expect(messages).toContain('未知关系类型')
  })

  it('级联删除包含传递引用；nextRelationKey 取最小空闲编号', () => {
    const relations = [
      relation('R1', 'J', [
        { kind: 'element', key: 'E1' },
        { kind: 'element', key: 'E2' },
      ]),
      relation('R2', 'S', [
        { kind: 'relation', key: 'R1' },
        { kind: 'element', key: 'E3' },
      ]),
      relation('R3', 'M', [
        { kind: 'relation', key: 'R2' },
        { kind: 'element', key: 'E1' },
      ]),
      relation('R4', 'S', [
        { kind: 'element', key: 'E2' },
        { kind: 'element', key: 'E3' },
      ]),
    ]
    expect(cascadeDeleteKeys(relations, 'R1')).toEqual(['R1', 'R2', 'R3'])
    expect(relationDependents(relations, 'R2').map((item) => item.key)).toEqual(['R3'])
    expect(cascadeDeleteKeys(relations, 'R4')).toEqual(['R4'])
    expect(nextRelationKey(['R1', 'R2', 'R3'])).toBe('R4')
    expect(nextRelationKey(['R1', 'R3'])).toBe('R2')
  })
})

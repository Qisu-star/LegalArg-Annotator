import { describe, expect, it } from 'vitest'
import {
  deriveDiagramModel,
  elementNodeId,
  hasDiagramContent,
  normalizeDiagramLayout,
  relationNodeId,
  type DiagramElementInput,
  type DiagramLayout,
  type DiagramModel,
  type DiagramNodeSpec,
  type DiagramRelationInput,
} from './diagram'

function elementsOf(...seqs: number[]): DiagramElementInput[] {
  return seqs.map((seq) => ({ key: `e${seq}`, seq }))
}

function el(seq: number) {
  return { kind: 'element', key: `e${seq}` }
}

function relNode(model: DiagramModel, key: string): DiagramNodeSpec {
  const node = model.nodes.find((item) => item.id === relationNodeId(key))
  if (!node) throw new Error(`缺少关系节点 ${key}`)
  return node
}

function anyNode(model: DiagramModel, id: string): DiagramNodeSpec {
  const node = model.nodes.find((item) => item.id === id)
  if (!node) throw new Error(`缺少节点 ${id}`)
  return node
}

function overlaps(left: DiagramNodeSpec, right: DiagramNodeSpec): boolean {
  return (
    left.x < right.x + right.width &&
    right.x < left.x + left.width &&
    left.y < right.y + right.height &&
    right.y < left.y + left.height
  )
}

function expectNoOverlap(model: DiagramModel): void {
  for (let i = 0; i < model.nodes.length; i += 1) {
    for (let j = i + 1; j < model.nodes.length; j += 1) {
      expect(overlaps(model.nodes[i], model.nodes[j]), `${model.nodes[i].id} × ${model.nodes[j].id}`).toBe(false)
    }
  }
}

function expectWellFormedEdges(model: DiagramModel): void {
  const nodeIds = new Set(model.nodes.map((node) => node.id))
  const edgeIds = new Set<string>()
  for (const edge of model.edges) {
    expect(nodeIds.has(edge.source)).toBe(true)
    expect(nodeIds.has(edge.target)).toBe(true)
    expect(edge.source).not.toBe(edge.target)
    expect(edgeIds.has(edge.id)).toBe(false)
    edgeIds.add(edge.id)
  }
}

function edgeTargets(model: DiagramModel, source: string): string[] {
  return model.edges.filter((edge) => edge.source === source).map((edge) => edge.target)
}

function edgeSources(model: DiagramModel, target: string): string[] {
  return model.edges.filter((edge) => edge.target === target).map((edge) => edge.source)
}

describe('diagram domain（013 论证图示派生）', () => {
  it('节点 ID 约定为 element:<key> / relation:<key>', () => {
    expect(elementNodeId('e1')).toBe('element:e1')
    expect(relationNodeId('r1')).toBe('relation:r1')
  })

  describe('normalizeDiagramLayout 容错', () => {
    it('非法或缺失的布局返回空 nodes', () => {
      for (const invalid of [null, undefined, 'oops', 12, true, [], { nodes: null }, { nodes: 'x' }, { nodes: [] }]) {
        expect(normalizeDiagramLayout(invalid)).toEqual({ nodes: {} })
      }
    })

    it('只保留有限数值坐标并丢弃其他字段', () => {
      const normalized = normalizeDiagramLayout({
        nodes: {
          'element:e1': { x: 10, y: 20, width: 99 },
          'relation:r1': { x: -3.5, y: 0 },
          'element:bad-x': { x: '10', y: 20 },
          'element:nan': { x: Number.NaN, y: 1 },
          'element:infinite': { x: 1, y: Number.POSITIVE_INFINITY },
          'element:missing-y': { x: 3 },
          'element:null': null,
        },
        viewport: { zoom: 2 },
      })
      expect(normalized).toEqual({
        nodes: {
          'element:e1': { x: 10, y: 20 },
          'relation:r1': { x: -3.5, y: 0 },
        },
      })
    })
  })

  describe('AC-01 各关系类型的节点、符号与边方向', () => {
    const elements = elementsOf(1, 2, 3)
    const relations: DiagramRelationInput[] = [
      { key: 's1', kind: 'S', operands: [el(1), el(2)] },
      { key: 'a1', kind: 'A', operands: [el(1), el(3)] },
      { key: 'j1', kind: 'J', operands: [el(2), el(3)] },
      { key: 'm1', kind: 'M', operands: [el(1), el(3)] },
      { key: 'i1', kind: 'I', operands: [el(1), el(2)] },
    ]
    const model = deriveDiagramModel(elements, relations)

    it('命题节点为只显示 P{seq} 的矩形，不含标签类型', () => {
      const elementNodes = model.nodes.filter((node) => node.kind === 'element')
      expect(elementNodes.map((node) => node.label)).toEqual(['P1', 'P2', 'P3'])
      expect(elementNodes.map((node) => node.elementKey)).toEqual(['e1', 'e2', 'e3'])
      expect(elementNodes.every((node) => node.relationKey === undefined)).toBe(true)
      expect(elementNodes[0].id).toBe(elementNodeId('e1'))
      expect(elementNodes[0].width).toBeGreaterThan(elementNodes[0].height)
    })

    it('S=实心圆 ●、A=空心圆 ○、J/M=带 + 的圆 ⊕，且各自是独立关系节点', () => {
      const s = relNode(model, 's1')
      const a = relNode(model, 'a1')
      const j = relNode(model, 'j1')
      const m = relNode(model, 'm1')
      expect(s).toMatchObject({ kind: 'relation', relationKind: 'S', relationKey: 's1', label: '●' })
      expect(a).toMatchObject({ kind: 'relation', relationKind: 'A', relationKey: 'a1', label: '○' })
      expect(j).toMatchObject({ kind: 'relation', relationKind: 'J', relationKey: 'j1', label: '⊕' })
      expect(m).toMatchObject({ kind: 'relation', relationKind: 'M', relationKey: 'm1', label: '⊕' })
      for (const node of [s, a, j, m]) {
        expect(node.width).toBe(node.height)
        expect(node.x).toBeGreaterThan(anyNode(model, elementNodeId('e1')).x)
      }
    })

    it('S/A/M 为有向边：操作数1 → 关系节点 → 操作数2', () => {
      for (const [key, first, second] of [
        ['s1', 'e1', 'e2'],
        ['a1', 'e1', 'e3'],
        ['m1', 'e1', 'e3'],
      ] as const) {
        const relationId = relationNodeId(key)
        expect(edgeSources(model, relationId)).toEqual([elementNodeId(first)])
        expect(edgeTargets(model, relationId)).toEqual([elementNodeId(second)])
        expect(model.edges.filter((edge) => edge.source === relationId || edge.target === relationId)).toHaveLength(2)
        expect(
          model.edges
            .filter((edge) => edge.source === relationId || edge.target === relationId)
            .every((edge) => edge.directed),
        ).toBe(true)
      }
    })

    it('J 为无向连线：关系节点连每个操作数，不表示方向', () => {
      const j = relNode(model, 'j1')
      expect(edgeSources(model, j.id)).toEqual([])
      expect(edgeTargets(model, j.id).sort()).toEqual([elementNodeId('e2'), elementNodeId('e3')].sort())
      expect(model.edges.filter((edge) => edge.source === j.id)).toHaveLength(2)
      expect(model.edges.filter((edge) => edge.source === j.id).every((edge) => edge.directed === false)).toBe(true)
    })

    it('I 不是圆形关系节点：矩形框内按原序以 “ / ” 串联，且自身不画边', () => {
      const i = relNode(model, 'i1')
      expect(i.kind).toBe('identity')
      expect(i.relationKind).toBe('I')
      expect(i.label).toBe('P1 / P2')
      expect(i.width).toBeGreaterThan(relNode(model, 's1').width)
      expect(model.edges.filter((edge) => edge.source === i.id || edge.target === i.id)).toHaveLength(0)
    })

    it('所有节点都在模型中且边只指向存在的节点', () => {
      expect(model.nodes).toHaveLength(8)
      expect(model.edges).toHaveLength(8)
      expect(model.empty).toBe(false)
      expectWellFormedEdges(model)
    })
  })

  describe('AC-09 I（同一）多操作数与表达式', () => {
    it('多个操作数同框按原序显示，规范化表达式对 I 升序排列', () => {
      const elements = elementsOf(1, 2, 3)
      const relations: DiagramRelationInput[] = [
        { key: 'i1', kind: 'I', operands: [el(3), el(1), el(2)] },
      ]
      const model = deriveDiagramModel(elements, relations)
      const identity = relNode(model, 'i1')
      expect(identity.kind).toBe('identity')
      expect(identity.label).toBe('P3 / P1 / P2')
      expect(model.expressions.i1).toBe('I(P3, P1, P2)')
      expect(model.normalizedExpressions.i1).toBe('I(P1, P2, P3)')
      expect(model.edges).toEqual([])
    })

    it('I 框宽度随操作数文本长度增长', () => {
      const elements = elementsOf(1, 2, 3, 4)
      const two = deriveDiagramModel(elements, [
        { key: 'i1', kind: 'I', operands: [el(1), el(2)] },
      ])
      const four = deriveDiagramModel(elements, [
        { key: 'i1', kind: 'I', operands: [el(1), el(2), el(3), el(4)] },
      ])
      expect(relNode(two, 'i1').label).toBe('P1 / P2')
      expect(relNode(four, 'i1').label).toBe('P1 / P2 / P3 / P4')
      expect(relNode(four, 'i1').width).toBeGreaterThan(relNode(two, 'i1').width)
    })
  })

  describe('AC-02 嵌套关系独立成层', () => {
    const elements = elementsOf(1, 2, 3, 4, 5)
    const relations: DiagramRelationInput[] = [
      { key: 'j1', kind: 'J', operands: [el(5), el(4)] },
      { key: 'm1', kind: 'M', operands: [{ kind: 'relation', key: 'j1' }, el(2)] },
    ]
    const model = deriveDiagramModel(elements, relations)

    it('内层 J 与外层 M 各自独立成节点，不合并、不省略', () => {
      const j = relNode(model, 'j1')
      const m = relNode(model, 'm1')
      expect(j.id).not.toBe(m.id)
      expect(j.relationKind).toBe('J')
      expect(m.relationKind).toBe('M')
      expect(model.nodes.filter((node) => node.kind !== 'element')).toHaveLength(2)
    })

    it('操作数1 嵌套关系 → 外层关系节点 → 操作数2，内层仍连接自己的操作数', () => {
      expect(edgeTargets(model, relationNodeId('j1')).sort()).toEqual(
        [elementNodeId('e4'), elementNodeId('e5'), relationNodeId('m1')].sort(),
      )
      expect(model.edges.find((edge) => edge.source === relationNodeId('j1') && edge.target === relationNodeId('m1'))).toMatchObject(
        { directed: true },
      )
      expect(edgeTargets(model, relationNodeId('m1'))).toEqual([elementNodeId('e2')])
      expect(edgeSources(model, relationNodeId('m1'))).toEqual([relationNodeId('j1')])
    })

    it('括号层级与图示层级一致：内层在左、外层在右，命题在最左列', () => {
      const left = anyNode(model, elementNodeId('e1'))
      const inner = relNode(model, 'j1')
      const outer = relNode(model, 'm1')
      expect(inner.x).toBeGreaterThan(left.x)
      expect(outer.x).toBeGreaterThan(inner.x)
      expect(model.nodes.filter((node) => node.kind === 'element').every((node) => node.x === left.x)).toBe(true)
    })

    it('嵌套表达式保留原序，规范化递归排序', () => {
      expect(model.expressions.j1).toBe('J(P5, P4)')
      expect(model.normalizedExpressions.j1).toBe('J(P4, P5)')
      expect(model.expressions.m1).toBe('M(J(P5, P4), P2)')
      expect(model.normalizedExpressions.m1).toBe('M(J(P4, P5), P2)')
    })

    it('外层关系可以引用 I（同一）矩形框作为操作数并连到该框', () => {
      const withIdentity = deriveDiagramModel(elements, [
        { key: 'i1', kind: 'I', operands: [el(1), el(2)] },
        { key: 's1', kind: 'S', operands: [{ kind: 'relation', key: 'i1' }, el(3)] },
      ])
      const identity = relNode(withIdentity, 'i1')
      expect(identity.kind).toBe('identity')
      expect(identity.label).toBe('P1 / P2')
      expect(edgeSources(withIdentity, relationNodeId('s1'))).toEqual([identity.id])
      expect(edgeTargets(withIdentity, relationNodeId('s1'))).toEqual([elementNodeId('e3')])
    })
  })

  describe('表达式（原序与规范化）', () => {
    it('原序表达式保留录入顺序，规范化 J 按最小要素序号升序', () => {
      const elements: DiagramElementInput[] = Array.from({ length: 8 }, (_, index) => ({
        key: `e${index + 1}`,
        seq: index + 1,
      }))
      const model = deriveDiagramModel(elements, [
        { key: 'r1', kind: 'J', operands: [el(8), el(6)] },
      ])
      expect(model.expressions.r1).toBe('J(P8, P6)')
      expect(model.normalizedExpressions.r1).toBe('J(P6, P8)')
    })

    it('S/A/M 为有序关系：原序与规范化一致', () => {
      const model = deriveDiagramModel(elementsOf(1, 2, 3), [
        { key: 's1', kind: 'S', operands: [el(2), el(1)] },
        { key: 'a1', kind: 'A', operands: [el(3), el(1)] },
        { key: 'm1', kind: 'M', operands: [el(2), el(3)] },
      ])
      expect(model.expressions.s1).toBe('S(P2, P1)')
      expect(model.normalizedExpressions.s1).toBe('S(P2, P1)')
      expect(model.expressions.a1).toBe('A(P3, P1)')
      expect(model.normalizedExpressions.a1).toBe('A(P3, P1)')
      expect(model.expressions.m1).toBe('M(P2, P3)')
      expect(model.normalizedExpressions.m1).toBe('M(P2, P3)')
    })

    it('要素按 seq 排序后编号，输入乱序不影响 P 序号与表达式', () => {
      const elements: DiagramElementInput[] = [
        { key: 'b', seq: 2 },
        { key: 'a', seq: 1 },
      ]
      const model = deriveDiagramModel(elements, [
        { key: 'j1', kind: 'J', operands: [{ kind: 'element', key: 'b' }, { kind: 'element', key: 'a' }] },
      ])
      const labels = model.nodes.filter((node) => node.kind === 'element').map((node) => [node.elementKey, node.label])
      expect(labels).toEqual([
        ['a', 'P1'],
        ['b', 'P2'],
      ])
      expect(model.expressions.j1).toBe('J(P2, P1)')
      expect(model.normalizedExpressions.j1).toBe('J(P1, P2)')
    })

    it('seq 不连续时，节点标签、表达式与文本替代保持同一 P 序号', () => {
      const elements: DiagramElementInput[] = [
        { key: 'a', seq: 3 },
        { key: 'b', seq: 7 },
      ]
      const model = deriveDiagramModel(elements, [
        { key: 's1', kind: 'S', operands: [{ kind: 'element', key: 'a' }, { kind: 'element', key: 'b' }] },
      ])
      expect(model.nodes.filter((node) => node.kind === 'element').map((node) => node.label)).toEqual(['P3', 'P7'])
      expect(model.expressions.s1).toBe('S(P3, P7)')
    })
  })

  describe('布局', () => {
    it('无保存布局时给出确定性的初始布局：命题在左列按 seq 自上而下', () => {
      const elements: DiagramElementInput[] = [
        { key: 'e3', seq: 3 },
        { key: 'e1', seq: 1 },
        { key: 'e2', seq: 2 },
      ]
      const relations: DiagramRelationInput[] = [{ key: 's1', kind: 'S', operands: [el(1), el(3)] }]
      const first = deriveDiagramModel(elements, relations)
      const second = deriveDiagramModel(elements, relations)
      expect(first).toEqual(second)

      const p1 = anyNode(first, elementNodeId('e1'))
      const p2 = anyNode(first, elementNodeId('e2'))
      const p3 = anyNode(first, elementNodeId('e3'))
      expect(p1.x).toBe(p2.x)
      expect(p2.x).toBe(p3.x)
      expect(p1.y).toBeLessThan(p2.y)
      expect(p2.y).toBeLessThan(p3.y)
      expectNoOverlap(first)
    })

    it('关系节点 y 对齐操作数序号范围的中点并夹在合理范围，且列内不重叠', () => {
      const elements = elementsOf(1, 2, 3, 4)
      const relations: DiagramRelationInput[] = [
        { key: 's1', kind: 'S', operands: [el(1), el(3)] },
        { key: 'j1', kind: 'J', operands: [el(2), el(4)] },
      ]
      const model = deriveDiagramModel(elements, relations)
      const p1 = anyNode(model, elementNodeId('e1'))
      const p2 = anyNode(model, elementNodeId('e2'))
      const p3 = anyNode(model, elementNodeId('e3'))
      const p4 = anyNode(model, elementNodeId('e4'))
      const bottom = p4.y + p4.height
      const center = (node: DiagramNodeSpec) => node.y + node.height / 2
      expect(center(relNode(model, 's1'))).toBeCloseTo((center(p1) + center(p3)) / 2, 5)
      expect(center(relNode(model, 'j1'))).toBeCloseTo((center(p2) + center(p4)) / 2, 5)
      for (const key of ['s1', 'j1']) {
        const node = relNode(model, key)
        expect(node.y).toBeGreaterThanOrEqual(0)
        expect(node.y + node.height).toBeLessThanOrEqual(bottom + node.height)
      }
      expectNoOverlap(model)
      expectWellFormedEdges(model)
    })

    it('同层多个关系不重叠且保持稳定顺序', () => {
      const elements = elementsOf(1, 2, 3)
      const relations: DiagramRelationInput[] = [
        { key: 's1', kind: 'S', operands: [el(1), el(3)] },
        { key: 'a1', kind: 'A', operands: [el(1), el(3)] },
        { key: 'm1', kind: 'M', operands: [el(1), el(3)] },
      ]
      const model = deriveDiagramModel(elements, relations)
      const sameColumn = ['s1', 'a1', 'm1'].map((key) => relNode(model, key))
      expect(new Set(sameColumn.map((node) => node.x)).size).toBe(1)
      expect(sameColumn[1].y).toBeGreaterThan(sameColumn[0].y)
      expect(sameColumn[2].y).toBeGreaterThan(sameColumn[1].y)
      expectNoOverlap(model)
    })

    it('已保存坐标优先，缺失的节点使用初始布局，布局不改变关系与表达式', () => {
      const elements = elementsOf(1, 2)
      const relations: DiagramRelationInput[] = [
        { key: 's1', kind: 'S', operands: [el(1), el(2)] },
        { key: 'j1', kind: 'J', operands: [el(1), el(2)] },
      ]
      const initial = deriveDiagramModel(elements, relations)
      const model = deriveDiagramModel(elements, relations, {
        nodes: {
          'element:e1': { x: 420.5, y: 210 },
          'relation:j1': { x: 700, y: 10 },
          'element:ghost': { x: 1, y: 2 },
        },
      })
      expect(anyNode(model, 'element:e1')).toMatchObject({ x: 420.5, y: 210 })
      expect(anyNode(model, 'relation:j1')).toMatchObject({ x: 700, y: 10 })
      expect(anyNode(model, 'element:e2')).toMatchObject({
        x: anyNode(initial, 'element:e2').x,
        y: anyNode(initial, 'element:e2').y,
      })
      expect(anyNode(model, 'relation:s1')).toMatchObject({
        x: anyNode(initial, 'relation:s1').x,
        y: anyNode(initial, 'relation:s1').y,
      })
      expect(model.nodes.some((node) => node.id === 'element:ghost')).toBe(false)
      expect(model.edges).toEqual(initial.edges)
      expect(model.expressions).toEqual(initial.expressions)
      expect(model.normalizedExpressions).toEqual(initial.normalizedExpressions)
    })

    it('缺失或非法的保存布局安全回退到初始布局', () => {
      const elements = elementsOf(1, 2)
      const relations: DiagramRelationInput[] = [{ key: 's1', kind: 'S', operands: [el(1), el(2)] }]
      const initial = deriveDiagramModel(elements, relations)
      const broken = {
        nodes: {
          'element:e1': { x: 'nope', y: 5 },
          'element:e2': { x: Number.NaN, y: 2 },
          'relation:s1': { x: 10 },
        },
      } as unknown as DiagramLayout
      const invalidLayouts: Array<DiagramLayout | null | undefined> = [
        null,
        undefined,
        {},
        { nodes: [] } as unknown as DiagramLayout,
        broken,
      ]
      for (const layout of invalidLayouts) {
        expect(deriveDiagramModel(elements, relations, layout)).toEqual(initial)
      }
    })

    it('布局缺失时所有要素与关系仍完整呈现（AC-06）', () => {
      const elements = elementsOf(1, 2, 3, 4)
      const relations: DiagramRelationInput[] = [
        { key: 'j1', kind: 'J', operands: [el(1), el(2)] },
        { key: 'm1', kind: 'M', operands: [{ kind: 'relation', key: 'j1' }, el(3)] },
        { key: 'i1', kind: 'I', operands: [el(3), el(4)] },
        { key: 's1', kind: 'S', operands: [el(4), el(1)] },
      ]
      const model = deriveDiagramModel(elements, relations, null)
      expect(model.nodes.filter((node) => node.kind === 'element')).toHaveLength(4)
      expect(model.nodes.filter((node) => node.kind !== 'element')).toHaveLength(4)
      expect(model.expressions.m1).toBe('M(J(P1, P2), P3)')
      expect(model.expressions.i1).toBe('I(P3, P4)')
      expect(model.expressions.s1).toBe('S(P4, P1)')
      expectNoOverlap(model)
      expectWellFormedEdges(model)
    })
  })

  describe('空态与 hasDiagramContent', () => {
    it('无要素且无关系时模型为空', () => {
      const model = deriveDiagramModel([], [])
      expect(model).toEqual({ nodes: [], edges: [], expressions: {}, normalizedExpressions: {}, empty: true })
      expect(hasDiagramContent([], [])).toBe(false)
    })

    it('只有要素时仍渲染要素节点、没有边，且不算空', () => {
      const model = deriveDiagramModel(elementsOf(1, 2), [])
      expect(model.empty).toBe(false)
      expect(model.nodes.map((node) => node.label)).toEqual(['P1', 'P2'])
      expect(model.edges).toEqual([])
      expect(model.expressions).toEqual({})
      expect(hasDiagramContent(elementsOf(1, 2), [])).toBe(true)
    })

    it('有关系时不算空；即使操作数全部悬空也保留关系节点以安全降级', () => {
      const relations: DiagramRelationInput[] = [
        { key: 's1', kind: 'S', operands: [{ kind: 'element', key: 'missing-1' }, { kind: 'element', key: 'missing-2' }] },
      ]
      const model = deriveDiagramModel([], relations)
      expect(model.empty).toBe(false)
      expect(model.nodes.map((node) => node.id)).toEqual([relationNodeId('s1')])
      expect(model.edges).toEqual([])
      expect(model.expressions.s1).toBe('S(?missing-1, ?missing-2)')
      expect(hasDiagramContent([], relations)).toBe(true)
    })
  })

  describe('数据缺失 / 引用悬空 / 非法输入的降级', () => {
    const elements = elementsOf(1, 2)

    it('悬空引用与非法 operand 被跳过，不崩溃也不产生非法边', () => {
      const relations: DiagramRelationInput[] = [
        {
          key: 's1',
          kind: 'S',
          operands: [{ kind: 'element', key: 'missing' }, el(1), el(2)],
        },
        {
          key: 'j1',
          kind: 'J',
          operands: [
            { kind: 'bogus', key: 'e1' },
            { kind: 'relation', key: 'nope' },
            el(2),
          ],
        },
      ]
      const model = deriveDiagramModel(elements, relations)
      expectWellFormedEdges(model)
      expect(model.nodes.filter((node) => node.kind === 'relation')).toHaveLength(2)
      expect(model.expressions.s1).toBe('S(?missing, P1, P2)')
      expect(model.expressions.j1).toBe('J(?nope, P2)')
      expect(edgeTargets(model, relationNodeId('s1'))).toEqual([elementNodeId('e1'), elementNodeId('e2')])
      expect(edgeSources(model, relationNodeId('s1'))).toEqual([])
      expect(edgeTargets(model, relationNodeId('j1'))).toEqual([elementNodeId('e2')])
    })

    it('未知关系类型被忽略且不影响其他关系与表达式', () => {
      const relations: DiagramRelationInput[] = [
        { key: 'x1', kind: 'X', operands: [el(1), el(2)] },
        { key: 's1', kind: 'S', operands: [el(1), el(2)] },
      ]
      const model = deriveDiagramModel(elements, relations)
      expect(model.nodes.some((node) => node.relationKey === 'x1')).toBe(false)
      expect(model.edges.every((edge) => !edge.id.includes(':x1:'))).toBe(true)
      expect(Object.keys(model.expressions)).toEqual(['s1'])
      expectWellFormedEdges(model)
    })

    it('自引用与循环引用安全终止：不产生自环，不无限递归', () => {
      const relations: DiagramRelationInput[] = [
        { key: 'self', kind: 'S', operands: [{ kind: 'relation', key: 'self' }, el(1)] },
        { key: 'c1', kind: 'S', operands: [{ kind: 'relation', key: 'c2' }, el(1)] },
        { key: 'c2', kind: 'S', operands: [{ kind: 'relation', key: 'c1' }, el(2)] },
      ]
      const model = deriveDiagramModel(elements, relations)
      expectWellFormedEdges(model)
      expect(model.edges.some((edge) => edge.source === relationNodeId('self') && edge.target === relationNodeId('self'))).toBe(false)
      expect(edgeTargets(model, relationNodeId('self'))).toEqual([elementNodeId('e1')])
      expect(model.expressions.c1).toContain('S(')
      expect(model.nodes.some((node) => node.relationKey === 'self')).toBe(true)
      expect(model.nodes.some((node) => node.relationKey === 'c1')).toBe(true)
      expect(model.nodes.some((node) => node.relationKey === 'c2')).toBe(true)
    })

    it('重复关系 key 只保留第一个，重复要素 key 只保留第一个', () => {
      const model = deriveDiagramModel(
        [
          { key: 'e1', seq: 1 },
          { key: 'e1', seq: 9 },
          { key: 'e2', seq: 2 },
        ],
        [
          { key: 'r1', kind: 'S', operands: [el(1), el(2)] },
          { key: 'r1', kind: 'A', operands: [el(2), el(1)] },
        ],
      )
      expect(model.nodes.filter((node) => node.elementKey === 'e1')).toHaveLength(1)
      expect(model.nodes.filter((node) => node.relationKey === 'r1')).toHaveLength(1)
      expect(relNode(model, 'r1').relationKind).toBe('S')
      expect(model.expressions.r1).toBe('S(P1, P2)')
      expectWellFormedEdges(model)
    })

    it('畸形条目安全降级：缺失 seq 的要素回退序号，非数组输入不崩溃', () => {
      const model = deriveDiagramModel(
        [null, { key: '', seq: 1 }, { key: 'e1', seq: Number.NaN }, { key: 'e2', seq: 2 }] as never,
        [null, { key: 'r1', kind: 'S', operands: 'oops' }, { key: 'r2', kind: 'J' }] as never,
      )
      const e1 = model.nodes.find((node) => node.elementKey === 'e1')
      expect(e1).toBeTruthy()
      expect(e1?.label).toMatch(/^P\d+$/)
      expect(model.nodes.some((node) => node.elementKey === 'e2' && node.label === 'P2')).toBe(true)
      expect(relNode(model, 'r1').label).toBe('●')
      expect(relNode(model, 'r2').label).toBe('⊕')
      expect(model.expressions.r1).toBe('S()')
      expect(model.expressions.r2).toBe('J()')
      expectWellFormedEdges(model)

      expect(() => deriveDiagramModel(undefined as never, undefined as never)).not.toThrow()
      expect(deriveDiagramModel(undefined as never, undefined as never).empty).toBe(true)
      expect(deriveDiagramModel(elements, undefined as never).nodes).toHaveLength(2)
    })
  })
})

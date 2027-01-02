import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ArgumentDiagram from './ArgumentDiagram.vue'
import {
  deriveDiagramModel,
  type DiagramElementInput,
  type DiagramLayout,
  type DiagramRelationInput,
} from '@/domain/diagram'

/**
 * jsdom 中没有真实 SVG 测量/ResizeObserver，真实 X6 的视图层无法可靠工作。
 * 这里 mock '@antv/x6'，用可用的假 Graph 验证组件对 X6 的调用与事件交互：
 * 容器/选项、按模型增删节点与边、node:moved 只写布局、props 更新同步 cells 不 emit。
 */
const fake = vi.hoisted(() => {
  type Handler = (payload: any) => void

  class FakeGraph {
    static instances: FakeGraph[] = []
    static throwOnConstruct = false
    static throwOnAddNode = false

    options: any
    nodes: any[] = []
    edges: any[] = []
    handlers = new Map<string, Handler[]>()
    disposed = false
    zoomLevel = 1
    fitCalls: any[] = []
    translations: Array<[number, number]> = []
    resizes: Array<[number | undefined, number | undefined]> = []
    view: { svg: SVGSVGElement } | undefined
    private stage: SVGGElement | undefined

    constructor(options: any) {
      if (FakeGraph.throwOnConstruct) throw new Error('internal-secret-construction-detail')
      this.options = options
      FakeGraph.instances.push(this)

      const NS = 'http://www.w3.org/2000/svg'
      const svg = document.createElementNS(NS, 'svg')
      svg.setAttribute('width', '100%')
      svg.setAttribute('height', '100%')
      const viewport = document.createElementNS(NS, 'g')
      viewport.setAttribute('class', 'x6-graph-svg-viewport')
      viewport.setAttribute('transform', 'matrix(1,0,0,1,12,8)')
      const primer = document.createElementNS(NS, 'g')
      primer.setAttribute('class', 'x6-graph-svg-primer')
      const stage = document.createElementNS(NS, 'g')
      stage.setAttribute('class', 'x6-graph-svg-stage')
      const decorator = document.createElementNS(NS, 'g')
      decorator.setAttribute('class', 'x6-graph-svg-decorator')
      const selection = document.createElementNS(NS, 'g')
      selection.textContent = 'SELECTION-HANDLE'
      decorator.appendChild(selection)
      const overlay = document.createElementNS(NS, 'g')
      overlay.setAttribute('class', 'x6-graph-svg-overlay')
      viewport.append(primer, stage, decorator, overlay)
      svg.appendChild(viewport)
      ;(options.container as HTMLElement).appendChild(svg)

      this.view = { svg }
      this.stage = stage
    }

    on(name: string, handler: Handler) {
      const list = this.handlers.get(name) ?? []
      list.push(handler)
      this.handlers.set(name, list)
      return this
    }

    off(name: string, handler: Handler) {
      const list = (this.handlers.get(name) ?? []).filter((item) => item !== handler)
      this.handlers.set(name, list)
      return this
    }

    emit(name: string, payload: any) {
      for (const handler of this.handlers.get(name) ?? []) handler(payload)
    }

    addNode(meta: any) {
      if (FakeGraph.throwOnAddNode) throw new Error('internal-secret-add-node-detail')
      this.nodes.push({ ...meta })
      if (this.stage) {
        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text')
        text.setAttribute('data-fake-node', meta.id)
        text.textContent = meta.attrs?.text?.text ?? meta.id
        this.stage.appendChild(text)
      }
      return meta
    }

    addEdge(meta: any) {
      this.edges.push({ ...meta })
      if (this.stage) {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
        path.setAttribute('data-fake-edge', meta.id)
        this.stage.appendChild(path)
      }
      return meta
    }

    clearCells() {
      this.nodes = []
      this.edges = []
      if (this.stage) this.stage.replaceChildren()
      return this
    }

    zoom(factor?: number, options?: any) {
      if (factor === undefined) return this.zoomLevel
      const min = options?.minScale ?? 0.25
      const max = options?.maxScale ?? 3
      this.zoomLevel = Math.min(max, Math.max(min, this.zoomLevel * factor))
      return this
    }

    zoomToFit(options?: any) {
      this.fitCalls.push(options ?? {})
      this.zoomLevel = 0.8
      return this
    }

    translateBy(dx: number, dy: number) {
      this.translations.push([dx, dy])
      return this
    }

    resize(width?: number, height?: number) {
      this.resizes.push([width, height])
      return this
    }

    getContentBBox() {
      if (this.nodes.length === 0) return { x: 0, y: 0, width: 0, height: 0 }
      let minX = Number.POSITIVE_INFINITY
      let minY = Number.POSITIVE_INFINITY
      let maxX = Number.NEGATIVE_INFINITY
      let maxY = Number.NEGATIVE_INFINITY
      for (const node of this.nodes) {
        minX = Math.min(minX, node.x)
        minY = Math.min(minY, node.y)
        maxX = Math.max(maxX, node.x + node.width)
        maxY = Math.max(maxY, node.y + node.height)
      }
      return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
    }

    dispose() {
      this.disposed = true
      this.view = undefined
      this.stage = undefined
    }
  }

  return { FakeGraph }
})

vi.mock('@antv/x6', () => ({ Graph: fake.FakeGraph }))

const ELEMENTS: DiagramElementInput[] = [
  { key: 'e1', seq: 1 },
  { key: 'e2', seq: 2 },
  { key: 'e3', seq: 3 },
]

function el(seq: number) {
  return { kind: 'element', key: `e${seq}` }
}

function rel(key: string, kind: string, operands: DiagramRelationInput['operands']): DiagramRelationInput {
  return { key, kind, operands }
}

type DiagramProps = {
  elements: DiagramElementInput[]
  relations: DiagramRelationInput[]
  layout?: DiagramLayout | null
  readonly?: boolean
  height?: number
  ariaLabel?: string
}

function mountDiagram(overrides: Partial<DiagramProps> = {}) {
  return mount(ArgumentDiagram, {
    props: {
      elements: ELEMENTS,
      relations: [],
      ...overrides,
    },
  })
}

function lastGraph() {
  const instances = fake.FakeGraph.instances
  const graph = instances[instances.length - 1]
  if (!graph) throw new Error('尚未创建 FakeGraph 实例')
  return graph
}

beforeEach(() => {
  fake.FakeGraph.instances.length = 0
  fake.FakeGraph.throwOnConstruct = false
  fake.FakeGraph.throwOnAddNode = false
})

describe('ArgumentDiagram（013 论证图示）', () => {
  it('配置 X6 的缩放/平移/只读交互，并按派生模型创建节点与边（AC-01/02/09）', async () => {
    const relations: DiagramRelationInput[] = [
      rel('s1', 'S', [el(1), el(2)]),
      rel('a1', 'A', [el(1), el(3)]),
      rel('m1', 'M', [el(2), el(3)]),
      rel('j1', 'J', [el(1), el(2), el(3)]),
      rel('i1', 'I', [el(2), el(1)]),
    ]
    const wrapper = mountDiagram({ relations })
    await nextTick()
    const graph = lastGraph()
    const model = deriveDiagramModel(ELEMENTS, relations, null)

    // 容器与 X6 选项：滚轮缩放 + 空白拖拽平移；编辑态可拖节点，边/标签不可拖。
    expect(fake.FakeGraph.instances).toHaveLength(1)
    expect(graph.options.container).toBe(wrapper.get('[data-testid="argument-diagram-canvas"]').element)
    expect(graph.options.panning).toMatchObject({ enabled: true })
    expect(graph.options.mousewheel).toMatchObject({ enabled: true, zoomAtMousePosition: true })
    expect(graph.options.interacting).toMatchObject({ nodeMovable: true, edgeMovable: false, edgeLabelMovable: false })
    expect(graph.options.height).toBe(400)
    expect(graph.options.autoResize).toBe(true)

    // 按模型添加全部节点（含坐标）与边，一个不多一个不少。
    expect(graph.nodes.map((node) => node.id)).toEqual(model.nodes.map((node) => node.id))
    expect(graph.edges.map((edge) => edge.id)).toEqual(model.edges.map((edge) => edge.id))
    expect(graph.nodes.map((node) => ({ id: node.id, x: node.x, y: node.y }))).toEqual(
      model.nodes.map((node) => ({ id: node.id, x: node.x, y: node.y })),
    )

    // 命题节点：矩形，只显示 P{seq}，不显示标签类型。
    const p1 = graph.nodes.find((node) => node.id === 'element:e1')
    expect(p1.shape).toBe('rect')
    expect(p1.attrs.text.text).toBe('P1')
    expect(p1.attrs.text.text).not.toMatch(/GM|SM|GF|SF|IS|AS|SS|JG|JD|事实|规范/)

    // 关系节点：圆形与符号；S 填充（实心），A 空心（白底）。
    const s1 = graph.nodes.find((node) => node.id === 'relation:s1')
    const a1 = graph.nodes.find((node) => node.id === 'relation:a1')
    const j1 = graph.nodes.find((node) => node.id === 'relation:j1')
    const m1 = graph.nodes.find((node) => node.id === 'relation:m1')
    for (const node of [s1, a1, j1, m1]) {
      expect(node.shape).toBe('circle')
      expect(node.width).toBe(node.height)
    }
    expect(s1.attrs.text.text).toBe('●')
    expect(a1.attrs.text.text).toBe('○')
    expect(j1.attrs.text.text).toBe('⊕')
    expect(m1.attrs.text.text).toBe('⊕')
    expect(s1.attrs.body.fill).not.toBe(a1.attrs.body.fill)
    expect(a1.attrs.body.fill).toBe('#ffffff')

    // I：矩形框内以 “ / ” 按原序串联，不是圆形关系节点。
    const identity = graph.nodes.find((node) => node.id === 'relation:i1')
    expect(identity.shape).toBe('rect')
    expect(identity.attrs.text.text).toBe('P2 / P1')
    expect(identity.width).toBeGreaterThan(44)

    // 边方向与箭头：S/A/M 有向，J 无向；I 自身无任何边。
    const findEdge = (source: string, target: string) =>
      graph.edges.find((edge) => edge.source === source && edge.target === target)
    expect(findEdge('element:e1', 'relation:s1')).toBeTruthy()
    expect(findEdge('relation:s1', 'element:e2')).toBeTruthy()
    expect(findEdge('element:e1', 'relation:a1')).toBeTruthy()
    expect(findEdge('relation:a1', 'element:e3')).toBeTruthy()
    expect(findEdge('element:e2', 'relation:m1')).toBeTruthy()
    expect(findEdge('relation:m1', 'element:e3')).toBeTruthy()
    expect(findEdge('relation:j1', 'element:e1')).toBeTruthy()
    expect(findEdge('relation:j1', 'element:e2')).toBeTruthy()
    expect(findEdge('relation:j1', 'element:e3')).toBeTruthy()
    expect(graph.edges.filter((edge) => edge.source === 'relation:i1' || edge.target === 'relation:i1')).toHaveLength(0)
    expect(findEdge('relation:s1', 'element:e2').attrs.line.targetMarker).toMatchObject({ name: 'block' })
    expect(findEdge('relation:s1', 'element:e2').data).toEqual({ directed: true })
    expect(findEdge('relation:j1', 'element:e1').attrs.line.targetMarker).toBeNull()
    expect(findEdge('relation:j1', 'element:e1').data).toEqual({ directed: false })

    // 首次挂载后适应内容。
    expect(graph.fitCalls).toHaveLength(1)
    expect(wrapper.emitted('update:layout')).toBeFalsy()
  })

  it('AC-02 嵌套关系 M(J(P4,P5), P2) 各自独立成节点，内层关系连到外层关系节点', async () => {
    const elements: DiagramElementInput[] = [
      { key: 'e1', seq: 1 },
      { key: 'e2', seq: 2 },
      { key: 'e3', seq: 3 },
      { key: 'e4', seq: 4 },
      { key: 'e5', seq: 5 },
    ]
    const relations: DiagramRelationInput[] = [
      rel('j1', 'J', [el(4), el(5)]),
      rel('m1', 'M', [{ kind: 'relation', key: 'j1' }, el(2)]),
    ]
    const wrapper = mountDiagram({ elements, relations })
    await nextTick()
    const graph = lastGraph()
    const model = deriveDiagramModel(elements, relations, null)

    const jNode = graph.nodes.find((node) => node.id === 'relation:j1')
    const mNode = graph.nodes.find((node) => node.id === 'relation:m1')
    expect(jNode).toBeTruthy()
    expect(mNode).toBeTruthy()
    expect(jNode.attrs.text.text).toBe('⊕')
    expect(mNode.attrs.text.text).toBe('⊕')
    const j = model.nodes.find((node) => node.id === 'relation:j1')!
    const m = model.nodes.find((node) => node.id === 'relation:m1')!
    expect(j.x).toBeLessThan(m.x)

    const findEdge = (source: string, target: string) =>
      graph.edges.find((edge) => edge.source === source && edge.target === target)
    expect(findEdge('relation:j1', 'element:e4')).toBeTruthy()
    expect(findEdge('relation:j1', 'element:e5')).toBeTruthy()
    expect(findEdge('relation:j1', 'relation:m1')).toBeTruthy()
    expect(findEdge('relation:m1', 'element:e2')).toBeTruthy()
    expect(graph.edges).toHaveLength(4)
    // 表达式作为文本替代与图一致。
    expect(wrapper.text()).toContain('J(P4, P5)')
    expect(wrapper.text()).toContain('M(J(P4, P5), P2)')
  })

  it('AC-03 仅用户拖拽结束（node:moved）时 emit update:layout：坐标取整并与已有布局合并', async () => {
    const relations: DiagramRelationInput[] = [rel('s1', 'S', [el(1), el(2)])]
    const layout: DiagramLayout = {
      nodes: {
        'element:e1': { x: 301.2, y: 120 },
        'relation:s1': { x: 650, y: 60 },
        'element:removed': { x: 5, y: 6 },
      },
    }
    const relationsSnapshot = JSON.stringify(relations)
    const elementsSnapshot = JSON.stringify(ELEMENTS)
    const wrapper = mountDiagram({ relations, layout })
    await nextTick()
    const graph = lastGraph()

    // 挂载与 props 渲染绝不 emit。
    expect(wrapper.emitted('update:layout')).toBeFalsy()
    // 保存的合法布局优先（含小数），缺失的节点使用初始布局。
    expect(graph.nodes.find((node) => node.id === 'element:e1')).toMatchObject({ x: 301.2, y: 120 })
    expect(graph.nodes.find((node) => node.id === 'relation:s1')).toMatchObject({ x: 650, y: 60 })
    const initial = deriveDiagramModel(ELEMENTS, relations, null)
    const e2Initial = initial.nodes.find((node) => node.id === 'element:e2')!
    expect(graph.nodes.find((node) => node.id === 'element:e2')).toMatchObject({
      x: e2Initial.x,
      y: e2Initial.y,
    })

    // 模拟 X6 在拖拽结束时触发 node:moved（坐标为浮点，应取整）。
    graph.emit('node:moved', {
      node: { id: 'relation:s1', position: () => ({ x: 444.6, y: 233.2 }) },
    })
    await nextTick()
    const events = wrapper.emitted('update:layout')!
    expect(events).toHaveLength(1)
    expect(events[0][0]).toEqual({
      nodes: {
        'element:e1': { x: 301.2, y: 120 },
        'relation:s1': { x: 445, y: 233 },
        'element:removed': { x: 5, y: 6 },
      },
    })
    // 关系与要素数据完全不被改写。
    expect(JSON.stringify(relations)).toBe(relationsSnapshot)
    expect(JSON.stringify(ELEMENTS)).toBe(elementsSnapshot)
    expect(propsRelations(wrapper)).toBe(relations)

    // 父组件把 emit 的布局写回 props：同步 cells 到新坐标，且不再次 emit。
    await wrapper.setProps({ layout: events[0][0] as DiagramLayout })
    await nextTick()
    expect(wrapper.emitted('update:layout')).toHaveLength(1)
    expect(graph.nodes.find((node) => node.id === 'relation:s1')).toMatchObject({ x: 445, y: 233 })
    expect(graph.nodes.find((node) => node.id === 'element:e1')).toMatchObject({ x: 301.2, y: 120 })
  })

  it('AC-07 只读时不拖动节点、重置布局禁用且 node:moved 不产生任何写入；缩放/适应仍可用', async () => {
    const relations: DiagramRelationInput[] = [rel('s1', 'S', [el(1), el(2)])]
    const layout: DiagramLayout = { nodes: { 'element:e1': { x: 300, y: 300 } } }
    const wrapper = mountDiagram({ relations, layout, readonly: true })
    await nextTick()
    const graph = lastGraph()

    expect(graph.options.interacting.nodeMovable).toBe(false)
    const reset = wrapper.get('[data-action="reset-layout"]')
    expect(reset.attributes('disabled')).toBeDefined()
    expect(reset.attributes('aria-label')).toContain('只读')
    expect(wrapper.find('[data-testid="argument-diagram-readonly"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('只读视图')

    // 只读视图仍可缩放/适应。
    expect(wrapper.get('[data-action="zoom-in"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-action="fit"]').attributes('disabled')).toBeUndefined()
    const beforeZoom = graph.zoomLevel
    await wrapper.get('[data-action="zoom-in"]').trigger('click')
    expect(graph.zoomLevel).toBeGreaterThan(beforeZoom)
    const fitsBefore = graph.fitCalls.length
    await wrapper.get('[data-action="fit"]').trigger('click')
    expect(graph.fitCalls.length).toBe(fitsBefore + 1)

    // 即使 X6 触发 node:moved，组件也不 emit，也不改写保存布局。
    graph.emit('node:moved', {
      node: { id: 'relation:s1', position: () => ({ x: 500, y: 500 }) },
    })
    await nextTick()
    expect(wrapper.emitted('update:layout')).toBeFalsy()
    expect(graph.nodes.find((node) => node.id === 'element:e1')).toMatchObject({ x: 300, y: 300 })
  })

  it('AC-04/06 props 变化时同步 cells 且绝不 emit；空态与“仅要素”提示正确', async () => {
    const wrapper = mountDiagram({ elements: [], relations: [] })
    await nextTick()
    const graph = lastGraph()

    // 空态：明确说明，不是错误页；图上有 0 个图元。
    expect(graph.nodes).toHaveLength(0)
    expect(graph.edges).toHaveLength(0)
    expect(wrapper.find('[data-testid="argument-diagram-empty"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="argument-diagram-empty"]').text()).toContain('暂无论证图示')
    expect(wrapper.text()).toContain('要素')
    expect(wrapper.text()).toContain('关系')
    expect(wrapper.find('.argument-diagram-error').exists()).toBe(false)
    expect(wrapper.emitted('update:layout')).toBeFalsy()
    expect(graph.fitCalls).toHaveLength(0)

    // 只有要素：仍渲染要素节点，并提示尚无关系。
    await wrapper.setProps({ elements: ELEMENTS })
    await nextTick()
    expect(graph.nodes.map((node) => node.id)).toEqual(['element:e1', 'element:e2', 'element:e3'])
    expect(graph.edges).toHaveLength(0)
    expect(wrapper.find('[data-testid="argument-diagram-empty"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('尚无关系，图中仅显示要素')
    expect(wrapper.emitted('update:layout')).toBeFalsy()

    // 新增关系：图示同步出现关系节点与边，表达式文本替代同步。
    await wrapper.setProps({ relations: [rel('s1', 'S', [el(2), el(3)])] })
    await nextTick()
    expect(graph.nodes.some((node) => node.id === 'relation:s1')).toBe(true)
    expect(graph.edges.map((edge) => [edge.source, edge.target])).toEqual([
      ['element:e2', 'relation:s1'],
      ['relation:s1', 'element:e3'],
    ])
    expect(wrapper.text()).toContain('S(P2, P3)')
    expect(wrapper.text()).not.toContain('尚无关系，图中仅显示要素')
    expect(wrapper.emitted('update:layout')).toBeFalsy()

    // 修改关系：变更同步，不残留旧关系节点/边。
    await wrapper.setProps({ relations: [rel('j1', 'J', [el(1), el(3)])] })
    await nextTick()
    expect(graph.nodes.some((node) => node.id === 'relation:s1')).toBe(false)
    expect(graph.nodes.some((node) => node.id === 'relation:j1')).toBe(true)
    expect(graph.edges.every((edge) => edge.source === 'relation:j1')).toBe(true)
    expect(wrapper.text()).toContain('J(P1, P3)')
    expect(wrapper.text()).not.toContain('S(P2, P3)')

    // 删除全部关系与要素：回到空态；全程不 emit。
    await wrapper.setProps({ relations: [], elements: [] })
    await nextTick()
    expect(graph.nodes).toHaveLength(0)
    expect(graph.edges).toHaveLength(0)
    expect(wrapper.find('[data-testid="argument-diagram-empty"]').exists()).toBe(true)
    expect(wrapper.emitted('update:layout')).toBeFalsy()
  })

  it('只读状态切换时重建 X6 实例、同步 cells 且不 emit', async () => {
    const relations: DiagramRelationInput[] = [rel('s1', 'S', [el(1), el(2)])]
    const wrapper = mountDiagram({ relations })
    await nextTick()
    const first = lastGraph()
    expect(first.options.interacting.nodeMovable).toBe(true)

    await wrapper.setProps({ readonly: true })
    await nextTick()
    expect(first.disposed).toBe(true)
    expect(fake.FakeGraph.instances).toHaveLength(2)
    const second = lastGraph()
    expect(second.options.interacting.nodeMovable).toBe(false)
    expect(second.nodes.map((node) => node.id)).toEqual(first.nodes.map((node) => node.id))
    expect(wrapper.emitted('update:layout')).toBeFalsy()

    await wrapper.setProps({ readonly: false })
    await nextTick()
    expect(lastGraph().options.interacting.nodeMovable).toBe(true)
    expect(fake.FakeGraph.instances).toHaveLength(3)
    expect(wrapper.emitted('update:layout')).toBeFalsy()
  })

  it('节点点击切换视图层选中 class（只读也允许），重渲染时清除，不写任何数据', async () => {
    const relations: DiagramRelationInput[] = [rel('s1', 'S', [el(1), el(2)])]
    const wrapper = mountDiagram({ relations, readonly: true })
    await nextTick()
    const graph = lastGraph()
    const classes = new Set<string>()
    const view = {
      addClass: (name: string) => classes.add(name),
      removeClass: (name: string) => classes.delete(name),
    }
    graph.emit('node:click', { node: { id: 'relation:s1' }, view })
    expect(classes.has('argument-diagram-node-selected')).toBe(true)
    graph.emit('blank:click', {})
    expect(classes.has('argument-diagram-node-selected')).toBe(false)

    graph.emit('node:click', { node: { id: 'relation:s1' }, view })
    expect(classes.size).toBe(1)
    // props 更新重建 cells 时选中态随旧视图一起清除，且不 emit 布局。
    await wrapper.setProps({ layout: { nodes: { 'element:e1': { x: 10, y: 10 } } } })
    await nextTick()
    expect(classes.has('argument-diagram-node-selected')).toBe(false)
    expect(wrapper.emitted('update:layout')).toBeFalsy()
  })

  it('AC-08 可访问名称、与图一致的文本替代，以及可键盘操作的 toolbar 控件', async () => {
    const elements: DiagramElementInput[] = Array.from({ length: 8 }, (_, index) => ({
      key: `e${index + 1}`,
      seq: index + 1,
    }))
    const relations: DiagramRelationInput[] = [
      rel('j1', 'J', [el(8), el(6)]),
      rel('m1', 'M', [{ kind: 'relation', key: 'j1' }, el(2)]),
    ]
    const wrapper = mountDiagram({ elements, relations, ariaLabel: '当前拼装关系图示' })
    await nextTick()

    // 容器有可理解的可访问名称。
    const figure = wrapper.get('[data-testid="argument-diagram"]')
    expect(figure.element.tagName).toBe('FIGURE')
    expect(figure.attributes('aria-label')).toBe('当前拼装关系图示')
    const canvas = wrapper.get('[data-testid="argument-diagram-canvas"]')
    expect(canvas.attributes('role')).toBe('img')
    expect(canvas.attributes('tabindex')).toBe('0')
    expect(canvas.attributes('aria-label')).toContain('8 个命题节点')
    expect(canvas.attributes('aria-label')).toContain('2 个关系节点')
    expect(canvas.attributes('aria-label')).toContain('文本替代')

    // 文本替代：原序 + 规范化表达式，J 规范化按最小要素序号升序，与图一致。
    const text = wrapper.get('[data-testid="argument-diagram-text-alternative"]')
    expect(text.attributes('aria-label')).toBe('关系表达式文本替代')
    expect(text.text()).toContain('J(P8, P6)')
    expect(text.text()).toContain('J(P6, P8)')
    expect(text.text()).toContain('M(J(P8, P6), P2)')
    expect(text.text()).toContain('M(J(P6, P8), P2)')
    expect(text.text()).toContain('组合')
    expect(text.text()).toContain('匹配')
    expect(wrapper.findAll('[data-testid="argument-diagram-expressions"] li')).toHaveLength(2)
    // 图中节点与文本替代表达的是同一份数据。
    const graph = lastGraph()
    expect(graph.nodes.find((node) => node.id === 'relation:j1').attrs.text.text).toBe('⊕')
    expect(graph.nodes.find((node) => node.id === 'relation:m1').attrs.text.text).toBe('⊕')

    // toolbar：原生 button（键盘可聚焦/触发），均有可理解名称。
    const toolbar = wrapper.get('[data-testid="argument-diagram-toolbar"]')
    expect(toolbar.attributes('role')).toBe('toolbar')
    expect(toolbar.attributes('aria-label')).toBe('图示视图操作')
    const buttons = toolbar.findAll('button')
    expect(buttons.map((button) => button.attributes('data-action'))).toEqual([
      'zoom-in',
      'zoom-out',
      'fit',
      'reset-layout',
    ])
    for (const button of buttons) {
      expect(button.attributes('type')).toBe('button')
      expect(button.attributes('aria-label') ?? button.text()).toBeTruthy()
    }
    expect(toolbar.get('output').attributes('aria-label')).toBe('当前缩放比例')

    // 默认 aria-label。
    const defaultWrapper = mountDiagram({})
    expect(defaultWrapper.get('[data-testid="argument-diagram"]').attributes('aria-label')).toBe('论证结构图示')
    defaultWrapper.unmount()
  })

  it('AC-03/08 toolbar 点击缩放/适应/重置布局；重置只恢复初始坐标并 emit 一次', async () => {
    const relations: DiagramRelationInput[] = [
      rel('s1', 'S', [el(1), el(2)]),
      rel('j1', 'J', [el(2), el(3)]),
    ]
    const initial = deriveDiagramModel(ELEMENTS, relations, null)
    const saved: DiagramLayout = {
      nodes: {
        'element:e1': { x: 500, y: 500 },
        'relation:s1': { x: 900, y: 900 },
        'element:old': { x: 1, y: 1 },
      },
    }
    const wrapper = mountDiagram({ relations, layout: saved })
    await nextTick()
    const graph = lastGraph()
    expect(graph.nodes.find((node) => node.id === 'element:e1')).toMatchObject({ x: 500, y: 500 })

    // 放大 / 缩小（挂载时适应内容后的比例作为基准）。
    const beforeZoom = graph.zoomLevel
    await wrapper.get('[data-action="zoom-in"]').trigger('click')
    const afterIn = graph.zoomLevel
    expect(afterIn).toBeGreaterThan(beforeZoom)
    expect(wrapper.get('output').text()).toContain(`${Math.round(afterIn * 100)}%`)
    await wrapper.get('[data-action="zoom-out"]').trigger('click')
    expect(graph.zoomLevel).toBeCloseTo(beforeZoom, 5)

    // 适应窗口
    const fitsBefore = graph.fitCalls.length
    await wrapper.get('[data-action="fit"]').trigger('click')
    expect(graph.fitCalls.length).toBe(fitsBefore + 1)

    // 重置布局：图元恢复到初始坐标；emit 仅含坐标（当前节点 + 保留的历史节点），关系不变。
    await wrapper.get('[data-action="reset-layout"]').trigger('click')
    await nextTick()
    const events = wrapper.emitted('update:layout')!
    expect(events).toHaveLength(1)
    const payload = events[0][0] as DiagramLayout
    const expectedNodes: Record<string, { x: number; y: number }> = { 'element:old': { x: 1, y: 1 } }
    for (const node of initial.nodes) {
      expectedNodes[node.id] = { x: Math.round(node.x), y: Math.round(node.y) }
    }
    expect(payload).toEqual({ nodes: expectedNodes })
    expect(graph.nodes.find((node) => node.id === 'element:e1')).toMatchObject({ x: 0, y: 0 })
    const s1Initial = initial.nodes.find((node) => node.id === 'relation:s1')!
    expect(graph.nodes.find((node) => node.id === 'relation:s1')).toMatchObject({
      x: s1Initial.x,
      y: s1Initial.y,
    })
    expect(wrapper.text()).toContain('S(P1, P2)')

    // 父组件写回 emit 的布局：cells 再同步一次，但绝不再次 emit。
    await wrapper.setProps({ layout: payload })
    await nextTick()
    expect(wrapper.emitted('update:layout')).toHaveLength(1)
    expect(graph.nodes.find((node) => node.id === 'element:e1')).toMatchObject({ x: 0, y: 0 })
  })

  it('AC-08 聚焦图示后可用方向键平移、+/- 缩放、0 适应窗口', async () => {
    const wrapper = mountDiagram({ elements: ELEMENTS, relations: [] })
    await nextTick()
    const graph = lastGraph()
    const canvas = wrapper.get('[data-testid="argument-diagram-canvas"]')

    await canvas.trigger('keydown', { key: 'ArrowLeft' })
    await canvas.trigger('keydown', { key: 'ArrowRight' })
    await canvas.trigger('keydown', { key: 'ArrowUp' })
    await canvas.trigger('keydown', { key: 'ArrowDown' })
    expect(graph.translations).toEqual([
      [40, 0],
      [-40, 0],
      [0, 40],
      [0, -40],
    ])

    const beforeZoom = graph.zoomLevel
    await canvas.trigger('keydown', { key: '+' })
    expect(graph.zoomLevel).toBeCloseTo(beforeZoom * 1.15, 5)
    await canvas.trigger('keydown', { key: '-' })
    expect(graph.zoomLevel).toBeCloseTo(beforeZoom, 5)
    const fitsBefore = graph.fitCalls.length
    await canvas.trigger('keydown', { key: '0' })
    expect(graph.fitCalls.length).toBe(fitsBefore + 1)
    // 不产生布局写入。
    expect(wrapper.emitted('update:layout')).toBeFalsy()
  })

  it('导出 SVG 自包含：去掉屏幕变换与交互层、白底、viewBox 包住内容并含节点文本', async () => {
    const relations: DiagramRelationInput[] = [rel('s1', 'S', [el(1), el(2)])]
    const wrapper = mountDiagram({ relations })
    await nextTick()
    const exposed = wrapper.vm as unknown as {
      renderSvg: (name?: string) => Promise<{
        blob: Blob
        fileName: string
        mimeType: 'image/svg+xml'
        dataUrl: string
      }>
    }
    const result = await exposed.renderSvg()
    expect(result.fileName).toBe('argument-diagram.svg')
    expect(result.mimeType).toBe('image/svg+xml')
    expect(result.blob.type).toContain('image/svg+xml')
    expect(result.blob.size).toBeGreaterThan(0)
    expect(result.dataUrl.startsWith('data:image/svg+xml')).toBe(true)
    const markup = decodeURIComponent(result.dataUrl.slice(result.dataUrl.indexOf(',') + 1))
    expect(markup).toContain('xmlns="http://www.w3.org/2000/svg"')
    expect(markup).toContain('viewBox="')
    expect(markup).toContain('fill="#ffffff"')
    expect(markup).toContain('data-fake-node="element:e1"')
    expect(markup).toContain('>P1<')
    expect(markup).toContain('>●<')
    // 屏幕端的平移/缩放与选中层不能进入导出图。
    expect(markup).not.toContain('matrix(1,0,0,1,12,8)')
    expect(markup).not.toContain('SELECTION-HANDLE')
    expect(markup).not.toContain('x6-graph-svg-primer')
    expect(markup).not.toContain('x6-graph-svg-decorator')
    expect(markup).not.toContain('x6-graph-svg-overlay')

    // viewBox = 内容 bbox ± 24 内边距。
    const model = deriveDiagramModel(ELEMENTS, relations, null)
    const maxX = Math.max(...model.nodes.map((node) => node.x + node.width))
    const maxY = Math.max(...model.nodes.map((node) => node.y + node.height))
    const width = Math.ceil(maxX + 24) - Math.floor(-24)
    const height = Math.ceil(maxY + 24) - Math.floor(-24)
    expect(markup).toContain(`viewBox="-24 -24 ${width} ${height}"`)
    expect(markup).toContain(`width="${width}"`)
    expect(markup).toContain(`height="${height}"`)

    // 可自定义导出文件名；未填扩展名时自动补全，路径分隔符不会进入文件名。
    const named = await exposed.renderSvg('文书一 图示')
    expect(named.fileName).toBe('文书一 图示.svg')
    const withExtension = await exposed.renderSvg('../非法/命名.svg')
    expect(withExtension.fileName).toBe('命名.svg')
  })

  it('空图导出返回合法占位 SVG，而不是失败', async () => {
    const wrapper = mountDiagram({ elements: [], relations: [] })
    await nextTick()
    const exposed = wrapper.vm as unknown as {
      renderSvg: () => Promise<{ dataUrl: string; fileName: string }>
    }
    const result = await exposed.renderSvg()
    expect(result.fileName).toBe('argument-diagram.svg')
    const markup = decodeURIComponent(result.dataUrl.slice(result.dataUrl.indexOf(',') + 1))
    expect(markup).toContain('暂无可导出的图示内容')
    expect(markup).toContain('viewBox="0 0 800 400"')
  })

  it('渲染失败时在组件内显示可理解错误、不泄漏内部信息、不破坏外部数据，并可恢复', async () => {
    fake.FakeGraph.throwOnConstruct = true
    const relations: DiagramRelationInput[] = [rel('s1', 'S', [el(1), el(2)])]
    const snapshot = JSON.stringify({ elements: ELEMENTS, relations })
    const wrapper = mountDiagram({ relations })
    await nextTick()

    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain('图示渲染失败')
    expect(alert.text()).not.toContain('internal-secret')
    expect(wrapper.text()).not.toContain('internal-secret')
    // 数据不为空时不应误显示空态；所有视图操作禁用。
    expect(wrapper.find('[data-testid="argument-diagram-empty"]').exists()).toBe(false)
    for (const action of ['zoom-in', 'zoom-out', 'fit', 'reset-layout']) {
      expect(wrapper.get(`[data-action="${action}"]`).attributes('disabled')).toBeDefined()
    }
    // 外部数据未被改写；文本替代仍能按数据读出。
    expect(JSON.stringify({ elements: ELEMENTS, relations })).toBe(snapshot)
    expect(wrapper.text()).toContain('S(P1, P2)')
    expect(wrapper.emitted('update:layout')).toBeFalsy()

    // 故障解除后（切换只读重建）可恢复渲染，错误提示消失。
    fake.FakeGraph.throwOnConstruct = false
    await wrapper.setProps({ readonly: true })
    await nextTick()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(lastGraph().nodes.some((node) => node.id === 'relation:s1')).toBe(true)
    expect(wrapper.emitted('update:layout')).toBeFalsy()
  })

  it('同步 cells 失败时只显示错误提示，不向父组件抛出异常', async () => {
    fake.FakeGraph.throwOnAddNode = true
    const relations: DiagramRelationInput[] = [rel('s1', 'S', [el(1), el(2)])]
    const wrapper = mountDiagram({ relations })
    await nextTick()
    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain('图示渲染失败')
    expect(wrapper.text()).not.toContain('internal-secret-add-node')
    expect(wrapper.text()).toContain('S(P1, P2)')
    expect(wrapper.emitted('update:layout')).toBeFalsy()
  })

  it('height / ariaLabel 透传与自适应；只读模式不提供重置写入', async () => {
    const wrapper = mountDiagram({ height: 320, ariaLabel: '自定义图示名称' })
    await nextTick()
    expect(wrapper.get('[data-testid="argument-diagram"]').attributes('aria-label')).toBe('自定义图示名称')
    expect(wrapper.get('.argument-diagram-viewport').attributes('style')).toContain('height: 320px')
    expect(lastGraph().options.height).toBe(320)
    // 非法的 height 回退默认值。
    await wrapper.setProps({ height: Number.NaN })
    await nextTick()
    expect(wrapper.get('.argument-diagram-viewport').attributes('style')).toContain('height: 400px')
  })
})

function propsRelations(wrapper: ReturnType<typeof mountDiagram>): unknown {
  return wrapper.props('relations')
}

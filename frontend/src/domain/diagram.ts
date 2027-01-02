import {
  buildNormalizedRelationExpressions,
  buildRelationExpressions,
  type RelationKind,
  type RelationOperand,
  type TeachingElement,
  type TeachingRelation,
} from './teaching'

/**
 * 013 论证图示的纯派生逻辑（不依赖 Vue / X6）。
 *
 * 图示是要素、关系与布局的派生视图：节点/边/表达式全部由输入计算，
 * 拖拽只产生新的布局坐标，不会回写要素或关系。
 */

export type DiagramRelationKind = 'S' | 'A' | 'J' | 'M' | 'I'

export interface DiagramElementInput {
  key: string
  seq: number
}

export interface DiagramRelationInput {
  key: string
  kind: string
  operands: ReadonlyArray<{ kind: string; key: string }>
}

export interface DiagramLayoutNode {
  x: number
  y: number
}

export interface DiagramLayout {
  nodes?: Record<string, DiagramLayoutNode>
  [key: string]: unknown
}

export interface DiagramNodeSpec {
  id: string
  kind: 'element' | 'relation' | 'identity'
  relationKind?: DiagramRelationKind
  label: string
  x: number
  y: number
  width: number
  height: number
  elementKey?: string
  relationKey?: string
}

export interface DiagramEdgeSpec {
  id: string
  source: string
  target: string
  directed: boolean
}

export interface DiagramModel {
  nodes: DiagramNodeSpec[]
  edges: DiagramEdgeSpec[]
  expressions: Record<string, string>
  normalizedExpressions: Record<string, string>
  empty: boolean
}

export function elementNodeId(key: string): string {
  return `element:${key}`
}

export function relationNodeId(key: string): string {
  return `relation:${key}`
}

const RELATION_KINDS: readonly DiagramRelationKind[] = ['S', 'A', 'J', 'M', 'I']

/** 关系节点上的符号：支持=实心圆、反对=空心圆、组合/匹配=带“+”的圆。 */
const RELATION_GLYPHS: Record<Exclude<DiagramRelationKind, 'I'>, string> = {
  S: '●',
  A: '○',
  J: '⊕',
  M: '⊕',
}

const ELEMENT_WIDTH = 64
const ELEMENT_HEIGHT = 40
const ELEMENT_ROW_GAP = 28
const RELATION_SIZE = 44
const IDENTITY_HEIGHT = 40
const IDENTITY_MIN_WIDTH = 64
const IDENTITY_MAX_WIDTH = 400
const IDENTITY_CHAR_WIDTH = 8
const IDENTITY_PADDING_X = 32
/** 命题列与关系列、以及相邻关系列之间的水平间距（留出箭头与连线空间）。 */
const RELATION_COLUMN_GAP = 88
/** 同一关系列内上下两个节点之间的最小间距。 */
const RELATION_VERTICAL_GAP = 20
/**
 * 表达式里 P 序号与节点 P{seq} 保持一致：按 seq 定位适配数组下标。
 * 仅在 seq 为互异正整数且不超过该上限时启用，否则回退为按 seq 排序后的名次。
 */
const MAX_POSITIONAL_ORDINAL = 10000

interface CleanElement {
  key: string
  seq: number
  inputIndex: number
}

type CleanOperand = RelationOperand

interface CleanRelation {
  key: string
  kind: DiagramRelationKind
  operands: CleanOperand[]
  inputIndex: number
}

interface RelationPlacement {
  relation: CleanRelation
  width: number
  height: number
  depth: number
  x: number
  y: number
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isRelationKind(value: unknown): value is DiagramRelationKind {
  return typeof value === 'string' && (RELATION_KINDS as readonly string[]).includes(value)
}

function finiteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

/**
 * 容错读取布局：非法/缺失时返回 `{ nodes: {} }`；只保留坐标为有限数值的节点，
 * 其他字段一律丢弃，避免把不可信内容带入渲染或再次保存。
 */
export function normalizeDiagramLayout(layout: unknown): DiagramLayout {
  const entries: Array<[string, DiagramLayoutNode]> = []
  if (isObject(layout) && isObject(layout.nodes)) {
    for (const [id, position] of Object.entries(layout.nodes)) {
      if (!isNonEmptyString(id) || !isObject(position)) continue
      const { x, y } = position
      if (!finiteNumber(x) || !finiteNumber(y)) continue
      entries.push([id, { x, y }])
    }
  }
  // Object.fromEntries 会把 "__proto__" 之类键作为自有属性写入，避免原型污染。
  return { nodes: Object.fromEntries(entries) as Record<string, DiagramLayoutNode> }
}

/** 是否至少有一个要素或关系输入（空态判断用；与具体是否可渲染无关）。 */
export function hasDiagramContent(
  elements: ReadonlyArray<DiagramElementInput>,
  relations: ReadonlyArray<DiagramRelationInput>,
): boolean {
  const elementCount = Array.isArray(elements) ? elements.length : 0
  const relationCount = Array.isArray(relations) ? relations.length : 0
  return elementCount > 0 || relationCount > 0
}

function cleanElements(input: ReadonlyArray<DiagramElementInput>): CleanElement[] {
  const result: CleanElement[] = []
  if (!Array.isArray(input)) return result
  const seen = new Set<string>()
  input.forEach((item, index) => {
    if (!isObject(item)) return
    if (!isNonEmptyString(item.key) || seen.has(item.key)) return
    seen.add(item.key)
    const seq = finiteNumber(item.seq) ? item.seq : index + 1
    result.push({ key: item.key, seq, inputIndex: index })
  })
  return result.sort((left, right) => left.seq - right.seq || left.inputIndex - right.inputIndex)
}

function cleanRelations(input: ReadonlyArray<DiagramRelationInput>): CleanRelation[] {
  const result: CleanRelation[] = []
  if (!Array.isArray(input)) return result
  const seen = new Set<string>()
  input.forEach((item, index) => {
    if (!isObject(item)) return
    if (!isNonEmptyString(item.key) || seen.has(item.key)) return
    if (!isRelationKind(item.kind)) return
    const operands: CleanOperand[] = []
    if (Array.isArray(item.operands)) {
      for (const raw of item.operands) {
        if (!isObject(raw)) continue
        if (!isNonEmptyString(raw.key)) continue
        if (raw.kind === 'element' || raw.kind === 'relation') {
          operands.push({ kind: raw.kind, key: raw.key })
        }
      }
    }
    seen.add(item.key)
    result.push({ key: item.key, kind: item.kind, operands, inputIndex: index })
  })
  return result
}

function identityNodeWidth(label: string): number {
  const width = Math.ceil(IDENTITY_PADDING_X + IDENTITY_CHAR_WIDTH * label.length)
  return Math.min(IDENTITY_MAX_WIDTH, Math.max(IDENTITY_MIN_WIDTH, width))
}

function elementLabel(seq: number): string {
  return `P${seq}`
}

/**
 * 复用 teaching.ts 的表达式实现（它按“要素数组下标 + 1”生成 P 序号）。
 * 为了让文本替代中的 P 序号与图上节点的 P{seq} 一致：
 * - seq 为互异正整数时，把要素放到适配数组的 `seq - 1` 位置（空位用占位要素补齐）；
 * - 否则退回按 seq 排序后的名次，保证表达式仍可读且不崩溃。
 */
function adaptOrdinals(orderedElements: CleanElement[]): {
  ordinalByKey: Map<string, number>
  adapted: TeachingElement[]
} {
  const ordinalByKey = new Map<string, number>()
  const seqs = orderedElements.map((element) => element.seq)
  const positional =
    seqs.every((seq) => Number.isInteger(seq) && seq >= 1 && seq <= MAX_POSITIONAL_ORDINAL) &&
    new Set(seqs).size === seqs.length
  let size = orderedElements.length
  if (positional) {
    size = seqs.reduce((max, seq) => Math.max(max, seq), 0)
  }
  // 占位 key 含 NUL，正常要素 key 不会与之冲突；只用于占住数组下标，不会被任何操作数引用。
  const adapted: TeachingElement[] = Array.from({ length: size }, (_, index) => ({
    key: `\u0000diagram-placeholder-${index}`,
    start: 0,
    end: 0,
    primaryTag: '',
  }))
  orderedElements.forEach((element, index) => {
    const ordinal = positional ? element.seq : index + 1
    ordinalByKey.set(element.key, ordinal)
    adapted[ordinal - 1] = { key: element.key, start: 0, end: 0, primaryTag: '' }
  })
  return { ordinalByKey, adapted }
}

function toTeachingRelations(relations: CleanRelation[]): TeachingRelation[] {
  return relations.map((relation) => ({
    key: relation.key,
    kind: relation.kind as RelationKind,
    operands: relation.operands.map((operand) => ({ kind: operand.kind, key: operand.key })),
  }))
}

/**
 * 由要素、关系与布局派生图示模型。
 *
 * - 命题 = 只显示 P{seq} 的矩形；S/A/J/M = 圆形关系节点；I = 矩形框内 “ / ” 串联操作数。
 * - S/A/M 有向：操作数1 → 关系节点 → 其余操作数；J 无向：关系节点连每个操作数；I 自身不画边。
 * - 布局优先采用 layout.nodes 中合法的保存坐标；缺失/非法节点用确定性初始布局（左列命题、
 *   按嵌套深度向右分层的关系列、列内避让不重叠）。
 * - 悬空引用、未知关系类型、非法 operand、自引用/循环引用均安全降级，不抛错。
 */
export function deriveDiagramModel(
  elements: ReadonlyArray<DiagramElementInput>,
  relations: ReadonlyArray<DiagramRelationInput>,
  layout?: DiagramLayout | null,
): DiagramModel {
  const orderedElements = cleanElements(elements)
  const cleanedRelations = cleanRelations(relations)
  const elementKeys = new Set(orderedElements.map((element) => element.key))
  const elementByKey = new Map(orderedElements.map((element) => [element.key, element]))
  const relationByKey = new Map(cleanedRelations.map((relation) => [relation.key, relation]))
  const savedNodes = normalizeDiagramLayout(layout).nodes ?? {}

  const { adapted } = adaptOrdinals(orderedElements)
  const teachingRelations = toTeachingRelations(cleanedRelations)
  const expressionMap = buildRelationExpressions(teachingRelations, adapted)
  const normalizedExpressionMap = buildNormalizedRelationExpressions(teachingRelations, adapted)
  const expressions: Record<string, string> = Object.fromEntries(expressionMap)
  const normalizedExpressions: Record<string, string> = Object.fromEntries(normalizedExpressionMap)

  // ---- 节点（先算尺寸与标签，再统一布局） ----
  const elementLabels = new Map(
    orderedElements.map((element) => [element.key, elementLabel(element.seq)]),
  )

  function relationLabel(relation: CleanRelation): { label: string; width: number; height: number } {
    if (relation.kind === 'I') {
      const parts = relation.operands.map((operand) => {
        if (operand.kind === 'element') {
          return elementLabels.get(operand.key) ?? `?${operand.key}`
        }
        return expressionMap.get(operand.key) ?? `?${operand.key}`
      })
      const label = parts.length > 0 ? parts.join(' / ') : '?'
      return { label, width: identityNodeWidth(label), height: IDENTITY_HEIGHT }
    }
    return { label: RELATION_GLYPHS[relation.kind], width: RELATION_SIZE, height: RELATION_SIZE }
  }

  // ---- 嵌套深度：内层（不引用其他关系）深度 0，越外层越大 ----
  const depthMemo = new Map<string, number>()
  const depthVisiting = new Set<string>()
  function relationDepth(key: string): number {
    const cached = depthMemo.get(key)
    if (cached !== undefined) return cached
    if (depthVisiting.has(key)) return 0
    const relation = relationByKey.get(key)
    if (!relation) return 0
    depthVisiting.add(key)
    let depth = 0
    for (const operand of relation.operands) {
      if (operand.kind !== 'relation' || operand.key === key) continue
      if (!relationByKey.has(operand.key)) continue
      depth = Math.max(depth, relationDepth(operand.key) + 1)
    }
    depthVisiting.delete(key)
    depthMemo.set(key, depth)
    return depth
  }

  // ---- 每个关系覆盖到的命题行（递归收集，循环安全） ----
  const rowIndexByElement = new Map(orderedElements.map((element, index) => [element.key, index]))
  const rowStep = ELEMENT_HEIGHT + ELEMENT_ROW_GAP
  const elementCenterY = (row: number): number => row * rowStep + ELEMENT_HEIGHT / 2
  const rowsMemo = new Map<string, Set<number>>()
  const rowsVisiting = new Set<string>()
  function relationRows(key: string): Set<number> {
    const cached = rowsMemo.get(key)
    if (cached) return cached
    const relation = relationByKey.get(key)
    if (!relation || rowsVisiting.has(key)) return new Set()
    rowsVisiting.add(key)
    const rows = new Set<number>()
    for (const operand of relation.operands) {
      if (operand.kind === 'element') {
        const row = rowIndexByElement.get(operand.key)
        if (row !== undefined) rows.add(row)
      } else {
        for (const row of relationRows(operand.key)) rows.add(row)
      }
    }
    rowsVisiting.delete(key)
    rowsMemo.set(key, rows)
    return rows
  }

  const hasElements = orderedElements.length > 0
  const lastRowBottom = hasElements
    ? (orderedElements.length - 1) * rowStep + ELEMENT_HEIGHT
    : 0

  const placements: RelationPlacement[] = cleanedRelations.map((relation) => {
    const { width, height } = relationLabel(relation)
    return { relation, width, height, depth: relationDepth(relation.key), x: 0, y: 0 }
  })

  // 列宽与列 x：命题列在最左；关系按深度依次向右。
  const columnWidths = new Map<number, number>()
  let maxDepth = -1
  for (const placement of placements) {
    maxDepth = Math.max(maxDepth, placement.depth)
    columnWidths.set(placement.depth, Math.max(columnWidths.get(placement.depth) ?? 0, placement.width))
  }
  const columnX = new Map<number, number>()
  let cursorX = hasElements ? ELEMENT_WIDTH : 0
  for (let depth = 0; depth <= maxDepth; depth += 1) {
    if (hasElements || depth > 0) cursorX += RELATION_COLUMN_GAP
    columnX.set(depth, cursorX)
    cursorX += columnWidths.get(depth) ?? 0
  }

  // 每列内：先取操作数序号范围的中点并夹在合理范围，再自上而下避让重叠。
  const placementsByDepth = new Map<number, RelationPlacement[]>()
  for (const placement of placements) {
    const list = placementsByDepth.get(placement.depth)
    if (list) list.push(placement)
    else placementsByDepth.set(placement.depth, [placement])
  }
  for (let depth = 0; depth <= maxDepth; depth += 1) {
    const column = placementsByDepth.get(depth) ?? []
    const x = columnX.get(depth) ?? 0
    for (const placement of column) {
      placement.x = x
      const rows = [...relationRows(placement.relation.key)].sort((left, right) => left - right)
      if (!hasElements || rows.length === 0) {
        placement.y = 0
        continue
      }
      const minRow = rows[0]
      const maxRow = rows[rows.length - 1]
      const centerY = (elementCenterY(minRow) + elementCenterY(maxRow)) / 2
      const rawTop = centerY - placement.height / 2
      const maxTop = Math.max(0, lastRowBottom - placement.height)
      placement.y = Math.min(Math.max(rawTop, 0), maxTop)
    }
    const ordered = [...column].sort(
      (left, right) => left.y - right.y || left.relation.inputIndex - right.relation.inputIndex,
    )
    let previousBottom = Number.NEGATIVE_INFINITY
    for (const placement of ordered) {
      let y = placement.y
      if (Number.isFinite(previousBottom)) {
        y = Math.max(y, previousBottom + RELATION_VERTICAL_GAP)
      }
      placement.y = y
      previousBottom = y + placement.height
    }
    // 若整列被推得过低，尽量整体上移回命题底部范围（空间不足时允许向下延伸，但不重叠）。
    if (hasElements && ordered.length > 0) {
      const overflow = previousBottom - lastRowBottom
      if (overflow > 0) {
        const topMost = ordered[0].y
        const shift = Math.min(overflow, topMost)
        if (shift > 0) {
          for (const placement of ordered) placement.y -= shift
        }
      }
    }
  }
  const placementByKey = new Map(placements.map((placement) => [placement.relation.key, placement]))

  // ---- 组装节点 ----
  const nodes: DiagramNodeSpec[] = []
  orderedElements.forEach((element, row) => {
    nodes.push({
      id: elementNodeId(element.key),
      kind: 'element',
      label: elementLabel(element.seq),
      x: 0,
      y: row * rowStep,
      width: ELEMENT_WIDTH,
      height: ELEMENT_HEIGHT,
      elementKey: element.key,
    })
  })
  for (const relation of cleanedRelations) {
    const placement = placementByKey.get(relation.key)
    if (!placement) continue
    const { label, width, height } = relationLabel(relation)
    const isIdentity = relation.kind === 'I'
    nodes.push({
      id: relationNodeId(relation.key),
      kind: isIdentity ? 'identity' : 'relation',
      relationKind: relation.kind,
      label,
      x: placement.x,
      y: placement.y,
      width: isIdentity ? width : RELATION_SIZE,
      height: isIdentity ? height : RELATION_SIZE,
      relationKey: relation.key,
    })
  }
  // 保存的布局坐标优先于初始布局（按节点 id 精确匹配；缺失/非法坐标已在 normalize 中剔除）。
  for (const node of nodes) {
    const saved = savedNodes[node.id]
    if (saved) {
      node.x = saved.x
      node.y = saved.y
    }
  }

  // ---- 组装边 ----
  const edges: DiagramEdgeSpec[] = []
  function operandNodeId(operand: CleanOperand): string | null {
    if (operand.kind === 'element') {
      return elementKeys.has(operand.key) ? elementNodeId(operand.key) : null
    }
    return relationByKey.has(operand.key) ? relationNodeId(operand.key) : null
  }
  for (const relation of cleanedRelations) {
    if (relation.kind === 'I') continue
    const relationId = relationNodeId(relation.key)
    relation.operands.forEach((operand, index) => {
      const operandId = operandNodeId(operand)
      // 悬空引用、未知类型或自引用：跳过该边，其他合法边照常绘制。
      if (!operandId || operandId === relationId) return
      const id = `edge:${relation.key}:${index}`
      if (relation.kind === 'J') {
        edges.push({ id, source: relationId, target: operandId, directed: false })
        return
      }
      // S/A/M：按语义顺序 操作数1 → 关系节点 → 其余操作数。
      if (index === 0) {
        edges.push({ id, source: operandId, target: relationId, directed: true })
      } else {
        edges.push({ id, source: relationId, target: operandId, directed: true })
      }
    })
  }

  return {
    nodes,
    edges,
    expressions,
    normalizedExpressions,
    empty: nodes.length === 0,
  }
}

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Graph } from '@antv/x6'
import {
  deriveDiagramModel,
  normalizeDiagramLayout,
  type DiagramElementInput,
  type DiagramEdgeSpec,
  type DiagramLayout,
  type DiagramLayoutNode,
  type DiagramModel,
  type DiagramNodeSpec,
  type DiagramRelationInput,
  type DiagramRelationKind,
} from '@/domain/diagram'
import { relationTypeName } from '@/domain/teaching'

/**
 * 论证图示（AntV X6）：由 elements / relations / layout 单向派生。
 * 用户拖拽节点结束只 emit `update:layout`（仅坐标），不会修改关系、要素或表达式。
 */
const props = withDefaults(
  defineProps<{
    elements: ReadonlyArray<DiagramElementInput>
    relations: ReadonlyArray<DiagramRelationInput>
    layout?: DiagramLayout | null
    readonly?: boolean
    height?: number
    ariaLabel?: string
  }>(),
  { layout: null, readonly: false, height: 400, ariaLabel: '论证结构图示' },
)

const emit = defineEmits<{ (e: 'update:layout', layout: DiagramLayout): void }>()

const FALLBACK_WIDTH = 960
const DEFAULT_HEIGHT = 400
const MIN_SCALE = 0.25
const MAX_SCALE = 3
const ZOOM_STEP = 1.15
const PAN_STEP = 40
const EXPORT_PADDING = 24
const EXPORT_SCALE = 2
const EXPORT_EMPTY_WIDTH = 800
const EXPORT_EMPTY_HEIGHT = 400
const SVG_NS = 'http://www.w3.org/2000/svg'
const FONT_MONO = "Consolas, 'Cascadia Code', 'Microsoft YaHei', 'PingFang SC', monospace"
const FONT_SANS = "'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC', system-ui, sans-serif"
const RENDER_ERROR_MESSAGE = '图示渲染失败，请稍后重试。已保存的要素、关系与布局不会受到影响。'
const EXPORT_NOT_READY_MESSAGE = '图示尚未就绪，暂时无法导出，请稍后重试。'
const EXPORT_FAILED_MESSAGE = '图示导出失败，请稍后重试。'
const EXPORT_EMPTY_TEXT = '暂无可导出的图示内容'

interface DiagramPalette {
  paper: string
  inkSoft: string
  muted: string
  accent: string
  accentStrong: string
  accentSoft: string
}

const FALLBACK_PALETTE: DiagramPalette = {
  paper: '#ffffff',
  inkSoft: '#31302e',
  muted: '#615d59',
  accent: '#1f4e79',
  accentStrong: '#173a5c',
  accentSoft: '#eef3f8',
}

const container = ref<HTMLDivElement | null>(null)
const renderError = ref('')
const graphReady = ref(false)
const zoomPercent = ref(100)

let graph: Graph | null = null
let palette: DiagramPalette = FALLBACK_PALETTE
/** 程序化同步 cells 期间为 true，确保不会把重渲染误判为用户拖拽。 */
let syncing = false
const SELECTION_CLASS = 'argument-diagram-node-selected'
interface SelectableView {
  addClass: (className: string) => unknown
  removeClass: (className: string) => unknown
}
/** 仅视图层的选中态（X6 核心包不含 selection 插件）：加 class 由 diagram.css 高亮，不写任何数据。 */
let selectedView: SelectableView | null = null

const model = computed<DiagramModel>(() =>
  deriveDiagramModel(props.elements, props.relations, props.layout),
)

const canvasHeight = computed(() => {
  const value = props.height
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : DEFAULT_HEIGHT
})

const elementCount = computed(() => model.value.nodes.filter((node) => node.kind === 'element').length)
const relationNodeCount = computed(() => model.value.nodes.length - elementCount.value)
const elementsOnly = computed(() => elementCount.value > 0 && relationNodeCount.value === 0)

interface RelationRow {
  key: string
  kind: DiagramRelationKind | null
  kindName: string
  original: string
  normalized: string
}

/** 与图一致的文本替代：每个关系的原序表达式与规范化表达式。 */
const relationRows = computed<RelationRow[]>(() => {
  const current = model.value
  const kinds = new Map<string, DiagramRelationKind>()
  for (const node of current.nodes) {
    if (node.relationKey && node.relationKind) kinds.set(node.relationKey, node.relationKind)
  }
  return Object.keys(current.expressions).map((key) => {
    const kind = kinds.get(key) ?? null
    return {
      key,
      kind,
      kindName: kind ? relationTypeName(kind) : '关系',
      original: current.expressions[key] ?? '',
      normalized: current.normalizedExpressions[key] ?? '',
    }
  })
})

const canvasAriaLabel = computed(() => {
  const current = model.value
  if (current.empty) return '论证结构图：暂无论证图示，当前没有要素或关系。'
  return `论证结构图：${elementCount.value} 个命题节点，${relationNodeCount.value} 个关系节点。各关系表达式见下方文本替代。`
})

const helpText = computed(() =>
  props.readonly
    ? '滚轮缩放，空白处拖拽平移；只读视图不能拖动节点。聚焦图示后可用方向键平移，+ / - 缩放，0 适应窗口。'
    : '滚轮缩放，空白处拖拽平移；拖拽节点可调整布局（仅保存节点位置，不改变关系）。聚焦图示后可用方向键平移，+ / - 缩放，0 适应窗口。',
)

const toolbarDisabled = computed(() => !graphReady.value || model.value.empty)

function readPalette(): DiagramPalette {
  try {
    const host = container.value ?? document.documentElement
    const styles = getComputedStyle(host)
    const read = (name: string, fallback: string): string => {
      const value = styles.getPropertyValue(name).trim()
      return value || fallback
    }
    return {
      paper: read('--paper', FALLBACK_PALETTE.paper),
      inkSoft: read('--ink-soft', FALLBACK_PALETTE.inkSoft),
      muted: read('--muted', FALLBACK_PALETTE.muted),
      accent: read('--accent', FALLBACK_PALETTE.accent),
      accentStrong: read('--accent-strong', FALLBACK_PALETTE.accentStrong),
      accentSoft: read('--accent-soft', FALLBACK_PALETTE.accentSoft),
    }
  } catch {
    return FALLBACK_PALETTE
  }
}

function addGraphNode(instance: Graph, node: DiagramNodeSpec, colors: DiagramPalette): void {
  const textBase = {
    text: node.label,
    textAnchor: 'middle' as const,
    textVerticalAnchor: 'middle' as const,
    refX: 0.5,
    refY: 0.5,
  }
  if (node.kind === 'element') {
    instance.addNode({
      id: node.id,
      shape: 'rect',
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
      attrs: {
        body: { fill: colors.paper, stroke: colors.accent, strokeWidth: 1.5, rx: 6, ry: 6 },
        text: { ...textBase, fill: colors.inkSoft, fontSize: 15, fontWeight: 700, fontFamily: FONT_MONO },
      },
      data: { diagramKind: 'element', elementKey: node.elementKey },
    })
    return
  }
  if (node.kind === 'identity') {
    instance.addNode({
      id: node.id,
      shape: 'rect',
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
      attrs: {
        body: { fill: colors.accentSoft, stroke: colors.accent, strokeWidth: 1.5, rx: 6, ry: 6 },
        text: { ...textBase, fill: colors.accentStrong, fontSize: 13, fontWeight: 600, fontFamily: FONT_MONO },
      },
      data: { diagramKind: 'identity', relationKind: node.relationKind, relationKey: node.relationKey },
    })
    return
  }
  // S = 实心圆（节点本身填实，字符与填充同色）；A = 空心圆；J/M = 带 “+” 的圆。
  const solid = node.relationKind === 'S'
  instance.addNode({
    id: node.id,
    shape: 'circle',
    x: node.x,
    y: node.y,
    width: node.width,
    height: node.height,
    attrs: {
      body: {
        fill: solid ? colors.accent : colors.paper,
        stroke: colors.accentStrong,
        strokeWidth: 1.6,
      },
      text: {
        ...textBase,
        fill: solid ? colors.accent : colors.accentStrong,
        fontSize: 20,
        fontWeight: 700,
        fontFamily: FONT_SANS,
      },
    },
    data: { diagramKind: 'relation', relationKind: node.relationKind, relationKey: node.relationKey },
  })
}

function addGraphEdge(instance: Graph, edge: DiagramEdgeSpec, colors: DiagramPalette): void {
  instance.addEdge({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    router: { name: 'manhattan', args: { padding: 14 } },
    connector: { name: 'rounded', args: { radius: 8 } },
    attrs: {
      line: {
        stroke: colors.accentStrong,
        strokeWidth: 1.6,
        sourceMarker: null,
        // J 为无向连线：不画箭头；S/A/M 用实心箭头指向语义上的目标。
        targetMarker: edge.directed ? { name: 'block', width: 10, height: 7 } : null,
      },
    },
    data: { directed: edge.directed },
  })
}

function clearSelection(): void {
  if (!selectedView) return
  try {
    selectedView.removeClass(SELECTION_CLASS)
  } catch {
    // 视图可能已随 cells 移除，忽略。
  }
  selectedView = null
}

function syncGraph(nextModel: DiagramModel): void {
  const instance = graph
  if (!instance) return
  syncing = true
  try {
    clearSelection()
    instance.clearCells()
    for (const node of nextModel.nodes) addGraphNode(instance, node, palette)
    for (const edge of nextModel.edges) addGraphEdge(instance, edge, palette)
    renderError.value = ''
  } catch {
    renderError.value = RENDER_ERROR_MESSAGE
  } finally {
    syncing = false
  }
}

function updateZoomPercent(): void {
  const instance = graph
  if (!instance) return
  const value = instance.zoom()
  if (typeof value === 'number' && Number.isFinite(value)) {
    zoomPercent.value = Math.round(value * 100)
  }
}

function fitGraph(): void {
  const instance = graph
  if (!instance || model.value.empty) return
  instance.zoomToFit({ padding: 28, minScale: MIN_SCALE, maxScale: 1.25 })
  updateZoomPercent()
}

function zoomIn(): void {
  const instance = graph
  if (!instance || model.value.empty) return
  instance.zoom(ZOOM_STEP, { minScale: MIN_SCALE, maxScale: MAX_SCALE })
  updateZoomPercent()
}

function zoomOut(): void {
  const instance = graph
  if (!instance || model.value.empty) return
  instance.zoom(1 / ZOOM_STEP, { minScale: MIN_SCALE, maxScale: MAX_SCALE })
  updateZoomPercent()
}

function fitToWindow(): void {
  fitGraph()
}

function onNodeMoved(nodeId: string, x: number, y: number): void {
  if (syncing || props.readonly) return
  const roundedX = Math.round(x)
  const roundedY = Math.round(y)
  if (!Number.isFinite(roundedX) || !Number.isFinite(roundedY)) return
  const current = normalizeDiagramLayout(props.layout)
  const nodes: Record<string, DiagramLayoutNode> = {
    ...(current.nodes ?? {}),
    [nodeId]: { x: roundedX, y: roundedY },
  }
  emit('update:layout', { ...current, nodes })
}

/**
 * 重置布局：恢复到确定性初始布局（丢弃所有保存坐标），只 emit 坐标，不改关系。
 * 只读模式下按钮禁用且函数内再次拦截，保证不产生任何写入。
 */
function resetLayout(): void {
  if (props.readonly || model.value.empty || !graph) return
  const initial = deriveDiagramModel(props.elements, props.relations, null)
  const current = normalizeDiagramLayout(props.layout)
  const nodes: Record<string, DiagramLayoutNode> = { ...(current.nodes ?? {}) }
  for (const node of initial.nodes) {
    nodes[node.id] = { x: Math.round(node.x), y: Math.round(node.y) }
  }
  syncGraph(initial)
  fitGraph()
  emit('update:layout', { ...current, nodes })
}

function onCanvasKeydown(event: KeyboardEvent): void {
  const instance = graph
  if (!instance || model.value.empty) return
  switch (event.key) {
    case 'ArrowLeft':
      // 方向键表示视口移动方向：视图向左 → 内容向右平移。
      instance.translateBy(PAN_STEP, 0)
      event.preventDefault()
      break
    case 'ArrowRight':
      instance.translateBy(-PAN_STEP, 0)
      event.preventDefault()
      break
    case 'ArrowUp':
      instance.translateBy(0, PAN_STEP)
      event.preventDefault()
      break
    case 'ArrowDown':
      instance.translateBy(0, -PAN_STEP)
      event.preventDefault()
      break
    case '+':
    case '=':
      zoomIn()
      event.preventDefault()
      break
    case '-':
    case '_':
      zoomOut()
      event.preventDefault()
      break
    case '0':
      fitToWindow()
      event.preventDefault()
      break
    default:
      break
  }
}

function createGraphInstance(): Graph {
  const element = container.value
  if (!element) throw new Error('diagram container is not mounted')
  palette = readPalette()
  const instance = new Graph({
    container: element,
    width: element.clientWidth || FALLBACK_WIDTH,
    height: canvasHeight.value,
    autoResize: true,
    // 图示规模小：同步渲染视图，保证添加图元后立即导出/适配时 stage DOM 已就绪。
    async: false,
    panning: { enabled: true, eventTypes: ['leftMouseDown'] },
    mousewheel: {
      enabled: true,
      modifiers: null,
      factor: 1.12,
      minScale: MIN_SCALE,
      maxScale: MAX_SCALE,
      zoomAtMousePosition: true,
    },
    interacting: {
      // 只读视图不允许拖动节点；编辑态可拖动节点调整布局，但仍不能拖动边/标签。
      nodeMovable: !props.readonly,
      edgeMovable: false,
      edgeLabelMovable: false,
      arrowheadMovable: false,
      vertexMovable: false,
      vertexAddable: false,
      vertexDeletable: false,
      magnetConnectable: false,
    },
  })
  instance.on('node:moved', ({ node }) => {
    if (!node) return
    const position = node.position()
    onNodeMoved(node.id, position.x, position.y)
  })
  // 节点选中：只切换视图 class（只读视图同样允许选中查看，但不写任何数据）。
  instance.on('node:click', ({ view }) => {
    clearSelection()
    if (!view) return
    view.addClass(SELECTION_CLASS)
    selectedView = view
  })
  instance.on('blank:click', () => clearSelection())
  instance.on('scale', ({ sx }) => {
    if (typeof sx === 'number' && Number.isFinite(sx)) {
      zoomPercent.value = Math.round(sx * 100)
    }
  })
  return instance
}

function disposeGraph(): void {
  const instance = graph
  graph = null
  graphReady.value = false
  selectedView = null
  if (!instance) return
  try {
    instance.dispose()
  } catch {
    // 释放失败不影响外部数据，也不应阻止组件卸载/重建。
  }
}

function setupGraph(fit: boolean): void {
  disposeGraph()
  renderError.value = ''
  try {
    const instance = createGraphInstance()
    graph = instance
    graphReady.value = true
    zoomPercent.value = 100
    syncGraph(model.value)
    if (fit && !model.value.empty) fitGraph()
    else updateZoomPercent()
  } catch {
    disposeGraph()
    zoomPercent.value = 100
    renderError.value = RENDER_ERROR_MESSAGE
  }
}

watch(model, (nextModel, previousModel) => {
  if (!graph) return
  syncGraph(nextModel)
  // 从空态首次出现内容时把视图对准新内容；普通数据更新保持用户当前缩放/平移。
  if (previousModel?.empty && !nextModel.empty) fitGraph()
})

watch(
  () => props.readonly,
  () => {
    // X6 的 interacting 只能在创建时确定；只读状态切换时重建图并同步 cells（不 emit）。
    if (container.value) setupGraph(false)
  },
)

watch(
  () => props.height,
  () => {
    const instance = graph
    const element = container.value
    if (!instance || !element) return
    instance.resize(element.clientWidth || FALLBACK_WIDTH, canvasHeight.value)
  },
)

onMounted(() => setupGraph(true))
onBeforeUnmount(() => disposeGraph())

// ---------------------------------------------------------------------------
// 导出（核心包不含导出插件，自行基于 graph.view.svg 生成自包含 SVG / PNG / JPEG）
// ---------------------------------------------------------------------------

interface ExportBounds {
  x: number
  y: number
  width: number
  height: number
}

function exportContentBounds(instance: Graph, current: DiagramModel): ExportBounds | null {
  try {
    const bbox = instance.getContentBBox()
    const values = bbox ? [bbox.x, bbox.y, bbox.width, bbox.height] : []
    if (
      values.length === 4 &&
      values.every((value) => typeof value === 'number' && Number.isFinite(value)) &&
      bbox.width > 0 &&
      bbox.height > 0
    ) {
      return { x: bbox.x, y: bbox.y, width: bbox.width, height: bbox.height }
    }
  } catch {
    // 回退到按节点边界计算。
  }
  if (current.nodes.length === 0) return null
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const node of current.nodes) {
    minX = Math.min(minX, node.x)
    minY = Math.min(minY, node.y)
    maxX = Math.max(maxX, node.x + node.width)
    maxY = Math.max(maxY, node.y + node.height)
  }
  if (![minX, minY, maxX, maxY].every(Number.isFinite) || maxX <= minX || maxY <= minY) return null
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

function buildExportSvg(): { markup: string; width: number; height: number } {
  const instance = graph
  // 未挂载、渲染失败（可能只画了一半）时不导出残缺图，交给调用方展示可理解错误。
  if (!instance || renderError.value) throw new Error(EXPORT_NOT_READY_MESSAGE)
  const bounds = exportContentBounds(instance, model.value)
  let left = 0
  let top = 0
  let width = EXPORT_EMPTY_WIDTH
  let height = EXPORT_EMPTY_HEIGHT
  if (bounds) {
    left = Math.floor(bounds.x - EXPORT_PADDING)
    top = Math.floor(bounds.y - EXPORT_PADDING)
    const right = Math.ceil(bounds.x + bounds.width + EXPORT_PADDING)
    const bottom = Math.ceil(bounds.y + bounds.height + EXPORT_PADDING)
    width = Math.max(1, right - left)
    height = Math.max(1, bottom - top)
  }

  // 克隆 X6 的视图 SVG，保留 <defs>（箭头 marker）与图元 stage，去掉屏幕端的缩放/平移与交互层。
  const source = instance.view?.svg
  const svg = source
    ? (source.cloneNode(true) as SVGSVGElement)
    : document.createElementNS(SVG_NS, 'svg')
  svg.removeAttribute('style')
  svg.querySelectorAll('.x6-graph-svg-viewport').forEach((element) => element.removeAttribute('transform'))
  svg
    .querySelectorAll('.x6-graph-svg-primer, .x6-graph-svg-decorator, .x6-graph-svg-overlay')
    .forEach((element) => element.remove())
  svg.setAttribute('xmlns', SVG_NS)
  svg.setAttribute('width', String(width))
  svg.setAttribute('height', String(height))
  svg.setAttribute('viewBox', `${left} ${top} ${width} ${height}`)

  // 白底，保证导出图在任意查看器中背景一致、自包含。
  const background = document.createElementNS(SVG_NS, 'rect')
  background.setAttribute('x', String(left))
  background.setAttribute('y', String(top))
  background.setAttribute('width', String(width))
  background.setAttribute('height', String(height))
  background.setAttribute('fill', '#ffffff')
  svg.insertBefore(background, svg.firstChild)

  if (!bounds) {
    // 空图也返回合法的可读图片，而不是导出失败。
    const text = document.createElementNS(SVG_NS, 'text')
    text.setAttribute('x', String(left + width / 2))
    text.setAttribute('y', String(top + height / 2))
    text.setAttribute('text-anchor', 'middle')
    text.setAttribute('dominant-baseline', 'middle')
    text.setAttribute('fill', '#615d59')
    text.setAttribute('font-size', '16')
    text.setAttribute('font-family', FONT_SANS)
    text.textContent = EXPORT_EMPTY_TEXT
    svg.appendChild(text)
  }

  return { markup: new XMLSerializer().serializeToString(svg), width, height }
}

function resolveExportFileName(name: string | undefined, fallback: string): string {
  const trimmed = typeof name === 'string' ? name.trim() : ''
  if (!trimmed) return fallback
  // 只保留文件名部分，避免把路径带进下载名。
  const base = trimmed.replace(/^.*[\\/]/, '')
  const safe = base.replace(/[<>:"|?*\u0000-\u001f]/g, '_').trim()
  if (!safe) return fallback
  const dot = fallback.lastIndexOf('.')
  const extension = dot >= 0 ? fallback.slice(dot) : ''
  return extension && safe.toLowerCase().endsWith(extension) ? safe : `${safe}${extension}`
}

function loadExportImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(EXPORT_FAILED_MESSAGE))
    image.src = url
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob)
          else reject(new Error(EXPORT_FAILED_MESSAGE))
        },
        mimeType,
        quality,
      )
    } catch {
      reject(new Error(EXPORT_FAILED_MESSAGE))
    }
  })
}

async function renderRaster<M extends 'image/png' | 'image/jpeg'>(
  mimeType: M,
  extension: 'png' | 'jpg',
  fileName?: string,
): Promise<{ blob: Blob; fileName: string; mimeType: M; dataUrl?: string }> {
  const { markup, width, height } = buildExportSvg()
  const svgBlob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(svgBlob)
  try {
    const image = await loadExportImage(url)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * EXPORT_SCALE))
    canvas.height = Math.max(1, Math.round(height * EXPORT_SCALE))
    const context = canvas.getContext('2d')
    if (!context) throw new Error(EXPORT_FAILED_MESSAGE)
    // PNG 与 JPEG 都使用白色背景（JPEG 不支持透明；PNG 保持与导出图一致的纸白底）。
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const quality = mimeType === 'image/jpeg' ? 0.92 : undefined
    const blob = await canvasToBlob(canvas, mimeType, quality)
    let dataUrl: string | undefined
    try {
      const candidate = canvas.toDataURL(mimeType, quality)
      if (candidate.startsWith(`data:${mimeType}`)) dataUrl = candidate
    } catch {
      dataUrl = undefined
    }
    return {
      blob,
      fileName: resolveExportFileName(fileName, `argument-diagram.${extension}`),
      mimeType,
      ...(dataUrl ? { dataUrl } : {}),
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** 导出当前最终图示为自包含 SVG。fileName 可省略，默认 argument-diagram.svg。 */
async function renderSvg(
  fileName?: string,
): Promise<{ blob: Blob; fileName: string; mimeType: 'image/svg+xml'; dataUrl: string }> {
  const { markup } = buildExportSvg()
  const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' })
  return {
    blob,
    fileName: resolveExportFileName(fileName, 'argument-diagram.svg'),
    mimeType: 'image/svg+xml',
    dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`,
  }
}

/** 导出当前最终图示为白底 PNG（2x 缩放）。fileName 可省略，默认 argument-diagram.png。 */
async function renderPng(
  fileName?: string,
): Promise<{ blob: Blob; fileName: string; mimeType: 'image/png'; dataUrl?: string }> {
  return renderRaster('image/png', 'png', fileName)
}

/** 导出当前最终图示为白底 JPEG（2x 缩放）。fileName 可省略，默认 argument-diagram.jpg。 */
async function renderJpeg(
  fileName?: string,
): Promise<{ blob: Blob; fileName: string; mimeType: 'image/jpeg'; dataUrl?: string }> {
  return renderRaster('image/jpeg', 'jpg', fileName)
}

defineExpose({ renderSvg, renderPng, renderJpeg })
</script>

<template>
  <figure class="argument-diagram" :aria-label="ariaLabel" data-testid="argument-diagram">
    <div
      class="argument-diagram-toolbar"
      role="toolbar"
      aria-label="图示视图操作"
      data-testid="argument-diagram-toolbar"
    >
      <button
        type="button"
        class="stage-button is-secondary is-small"
        data-action="zoom-in"
        aria-label="放大图示"
        :disabled="toolbarDisabled"
        @click="zoomIn"
      >
        放大
      </button>
      <button
        type="button"
        class="stage-button is-secondary is-small"
        data-action="zoom-out"
        aria-label="缩小图示"
        :disabled="toolbarDisabled"
        @click="zoomOut"
      >
        缩小
      </button>
      <button
        type="button"
        class="stage-button is-secondary is-small"
        data-action="fit"
        aria-label="适应窗口"
        :disabled="toolbarDisabled"
        @click="fitToWindow"
      >
        适应窗口
      </button>
      <button
        type="button"
        class="stage-button is-secondary is-small"
        data-action="reset-layout"
        :aria-label="readonly ? '重置布局（只读模式下不可用）' : '重置布局'"
        :title="readonly ? '只读模式下不能重置布局' : '恢复自动初始布局，仅更新节点坐标'"
        :disabled="toolbarDisabled || readonly"
        @click="resetLayout"
      >
        重置布局
      </button>
      <output class="argument-diagram-zoom" aria-label="当前缩放比例" aria-live="polite">
        {{ zoomPercent }}%
      </output>
    </div>

    <div class="argument-diagram-viewport" :style="{ height: `${canvasHeight}px` }">
      <div
        ref="container"
        class="argument-diagram-canvas"
        role="img"
        :aria-label="canvasAriaLabel"
        tabindex="0"
        data-testid="argument-diagram-canvas"
        @keydown="onCanvasKeydown"
      ></div>
      <div
        v-if="model.empty && !renderError"
        class="argument-diagram-empty"
        role="status"
        data-testid="argument-diagram-empty"
      >
        <strong>暂无论证图示</strong>
        <p>当前既没有要素，也没有关系。添加要素与关系后，这里会自动生成图示。</p>
      </div>
      <p v-if="renderError" class="stage-alert is-error argument-diagram-error" role="alert">
        {{ renderError }}
      </p>
    </div>

    <p v-if="elementsOnly" class="stage-alert is-warning argument-diagram-hint" role="status">
      尚无关系，图中仅显示要素。
    </p>

    <p class="argument-diagram-help">{{ helpText }}</p>
    <p v-if="readonly" class="argument-diagram-readonly" data-testid="argument-diagram-readonly">
      只读视图：可以缩放、平移和选中节点，但不能拖动节点或重置布局。
    </p>

    <figcaption
      class="argument-diagram-text"
      aria-label="关系表达式文本替代"
      data-testid="argument-diagram-text-alternative"
    >
      <span class="argument-diagram-text-title">关系表达式（文本替代）</span>
      <p v-if="relationRows.length === 0" class="argument-diagram-text-empty">尚无关系表达式。</p>
      <ul v-else class="argument-diagram-expression-list" data-testid="argument-diagram-expressions">
        <li v-for="row in relationRows" :key="row.key" class="argument-diagram-expression">
          <code class="argument-diagram-expression-original">{{ row.original }}</code>
          <span class="argument-diagram-expression-meta">{{ row.kindName }}（{{ row.kind }}）</span>
          <span class="argument-diagram-expression-normalized">
            规范化：<code>{{ row.normalized }}</code>
          </span>
        </li>
      </ul>
    </figcaption>
  </figure>
</template>

<style src="../styles/diagram.css"></style>

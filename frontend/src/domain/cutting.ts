/**
 * 007 切割工作台的前端领域辅助：候选边界、预切单元、合并/拆分、
 * 浏览器侧无损校验与语义提示。服务端仍是最终校验权威。
 * 所有区间都是文书全文中的绝对 UTF-16 字符偏移，半开区间 [start, end)。
 */
export interface CuttingUnitRange {
  start: number
  end: number
}

export interface CandidateBoundary {
  position: number
  kind: 'primary' | 'secondary'
}

export interface CuttingValidation {
  valid: boolean
  message: string
  issue: { start: number; end: number } | null
}

export function cloneUnits(units: ReadonlyArray<CuttingUnitRange>): CuttingUnitRange[] {
  return units.map((unit) => ({ start: unit.start, end: unit.end }))
}

export function sortUnits(units: ReadonlyArray<CuttingUnitRange>): CuttingUnitRange[] {
  return [...units].sort((left, right) => left.start - right.start || left.end - right.end)
}

/**
 * 句号/分号为一级边界，逗号为二级考查点；顿号不是边界，双引号内部不产生候选边界。
 */
export function deriveCandidateBoundaries(text: string, baseOffset: number): CandidateBoundary[] {
  const boundaries: CandidateBoundary[] = []
  let quote: '"' | '“' | null = null
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quote !== null) {
      if ((quote === '“' && char === '”') || (quote === '"' && char === '"')) quote = null
      continue
    }
    if (char === '“' || char === '"') {
      quote = char
      continue
    }
    const position = baseOffset + index + 1
    if (char === '。' || char === '；' || char === ';') {
      boundaries.push({ position, kind: 'primary' })
    } else if (char === '，' || char === ',') {
      boundaries.push({ position, kind: 'secondary' })
    }
  }
  return boundaries
}

/** 首次进入且服务端无草稿/版本时，以一级边界生成无损的预切单元。 */
export function precutUnits(text: string, baseOffset: number): CuttingUnitRange[] {
  if (!text) return []
  const end = baseOffset + text.length
  const primary = deriveCandidateBoundaries(text, baseOffset)
    .filter((boundary) => boundary.kind === 'primary' && boundary.position > baseOffset && boundary.position < end)
    .map((boundary) => boundary.position)
  const edges = [baseOffset, ...primary, end]
  const units: CuttingUnitRange[] = []
  for (let index = 0; index < edges.length - 1; index += 1) {
    if (edges[index] < edges[index + 1]) units.push({ start: edges[index], end: edges[index + 1] })
  }
  return units
}

/** 将 index 指向的单元与下一个相邻单元合并；不修改传入数组。 */
export function mergeUnitWithNext(
  units: ReadonlyArray<CuttingUnitRange>,
  index: number,
): CuttingUnitRange[] {
  if (index < 0 || index >= units.length - 1) return cloneUnits(units)
  const next = units.slice()
  next.splice(index, 2, { start: units[index].start, end: units[index + 1].end })
  return next
}

/** 在 position 处拆分包含它的单元；position 不在任何单元内部时保持不变。 */
export function splitUnitAt(
  units: ReadonlyArray<CuttingUnitRange>,
  position: number,
): CuttingUnitRange[] {
  const index = units.findIndex((unit) => unit.start < position && position < unit.end)
  if (index < 0) return cloneUnits(units)
  const target = units[index]
  const next = units.slice()
  next.splice(index, 1, { start: target.start, end: position }, { start: position, end: target.end })
  return next
}

/**
 * 客户端即时校验。返回首个问题范围供画布高亮；合法时 valid=true 且 issue=null。
 */
export function validateCuttingUnits(
  units: ReadonlyArray<CuttingUnitRange>,
  rangeStart: number,
  rangeEnd: number,
): CuttingValidation {
  const span = { start: rangeStart, end: Math.max(rangeStart, rangeEnd) }
  if (!units.length) {
    return { valid: false, message: '尚未形成切割单元，请从预切边界开始或恢复草稿。', issue: span }
  }
  for (let index = 0; index < units.length; index += 1) {
    const unit = units[index]
    const ordinal = index + 1
    if (!Number.isInteger(unit.start) || !Number.isInteger(unit.end)) {
      return { valid: false, message: `第 ${ordinal} 个单元包含非法偏移。`, issue: span }
    }
    if (unit.start >= unit.end) {
      return { valid: false, message: `第 ${ordinal} 个单元为空或方向错误。`, issue: span }
    }
    if (unit.start < rangeStart || unit.end > rangeEnd) {
      return { valid: false, message: `第 ${ordinal} 个单元超出裁判理由范围。`, issue: span }
    }
    if (index > 0) {
      const previous = units[index - 1]
      if (unit.start < previous.end) {
        return {
          valid: false,
          message: `第 ${ordinal} 个单元与前一单元重叠或顺序错误。`,
          issue: { start: unit.start, end: previous.end },
        }
      }
      if (unit.start > previous.end) {
        return {
          valid: false,
          message: `第 ${ordinal} 个单元之前有未覆盖的原文。`,
          issue: { start: previous.end, end: unit.start },
        }
      }
    } else if (unit.start > rangeStart) {
      return { valid: false, message: '裁判理由开头有未覆盖的原文。', issue: { start: rangeStart, end: unit.start } }
    }
  }
  const last = units[units.length - 1]
  if (last.end < rangeEnd) {
    return { valid: false, message: '裁判理由末尾有未覆盖的原文。', issue: { start: last.end, end: rangeEnd } }
  }
  return { valid: true, message: '切割单元完整覆盖裁判理由范围，无丢字、重叠或遗漏。', issue: null }
}

/** 仅作提示，不参与提交拦截。 */
export function semanticHints(
  units: ReadonlyArray<CuttingUnitRange>,
  text: string,
  baseOffset: number,
): string[] {
  const hints: string[] = []
  units.forEach((unit, index) => {
    const slice = text.slice(unit.start - baseOffset, unit.end - baseOffset).trim()
    if ((slice.endsWith('，') || slice.endsWith(',')) && hints.length < 3) {
      hints.push(`单元 ${index + 1} 以逗号结尾，请确认语义是否完整（提示不阻断提交）。`)
    } else if (slice.length > 0 && slice.length < 4 && hints.length < 3) {
      hints.push(`单元 ${index + 1} 较短，请确认是否为完整语义单元（提示不阻断提交）。`)
    }
  })
  return hints
}

export function unitKey(unit: CuttingUnitRange): string {
  return `${unit.start}-${unit.end}`
}

import { describe, expect, it } from 'vitest'
import {
  deriveCandidateBoundaries,
  mergeUnitWithNext,
  precutUnits,
  semanticHints,
  splitUnitAt,
  validateCuttingUnits,
} from './cutting'

describe('cutting domain（Spec 007）', () => {
  it('句号/分号为一级边界、逗号为二级边界，顿号与双引号内部不产生边界', () => {
    expect(deriveCandidateBoundaries('甲，乙、丙。“丁，戊。”己；庚', 100)).toEqual([
      { position: 102, kind: 'secondary' },
      { position: 106, kind: 'primary' },
      { position: 114, kind: 'primary' },
    ])
  })

  it('首次进入按一级边界生成无损预切单元', () => {
    const units = precutUnits('甲。乙，丙；丁', 100)
    expect(units).toEqual([
      { start: 100, end: 102 },
      { start: 102, end: 106 },
      { start: 106, end: 107 },
    ])
    expect(validateCuttingUnits(units, 100, 107).valid).toBe(true)
  })

  it('相邻单元合并与单元内部拆分保持原文覆盖', () => {
    const initial = precutUnits('甲。乙，丙；丁', 100)
    const merged = mergeUnitWithNext(initial, 0)
    expect(merged).toEqual([
      { start: 100, end: 106 },
      { start: 106, end: 107 },
    ])
    const split = splitUnitAt(merged, 104)
    expect(split).toEqual([
      { start: 100, end: 104 },
      { start: 104, end: 106 },
      { start: 106, end: 107 },
    ])
    expect(validateCuttingUnits(split, 100, 107).valid).toBe(true)
  })

  it('提交前校验拦截空单元、缺口、重叠与越界', () => {
    expect(validateCuttingUnits([], 100, 107).valid).toBe(false)
    expect(validateCuttingUnits([{ start: 100, end: 102 }, { start: 104, end: 107 }], 100, 107)).toMatchObject({
      valid: false,
      message: expect.stringContaining('未覆盖'),
    })
    expect(
      validateCuttingUnits([{ start: 100, end: 105 }, { start: 104, end: 107 }], 100, 107),
    ).toMatchObject({ valid: false, message: expect.stringContaining('重叠') })
    expect(validateCuttingUnits([{ start: 99, end: 107 }], 100, 107)).toMatchObject({
      valid: false,
      message: expect.stringContaining('超出'),
    })
    expect(validateCuttingUnits([{ start: 100, end: 100 }, { start: 100, end: 107 }], 100, 107).valid).toBe(false)
  })

  it('语义提示仅提示逗号结尾的单元，不作为校验结果', () => {
    const text = '甲，乙。丙'
    const units = [{ start: 10, end: 12 }, { start: 12, end: 15 }]
    expect(semanticHints(units, text, 10)[0]).toContain('逗号结尾')
    expect(validateCuttingUnits(units, 10, 15).valid).toBe(true)
  })
})

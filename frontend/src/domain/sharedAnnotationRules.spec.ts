import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  SUB_TYPES,
  buildNormalizedRelationExpressions,
  buildRelationExpressions,
  type RelationKind,
  type RelationOperand,
  type TeachingElement,
  type TeachingRelation,
} from './teaching'

interface SharedVectors {
  subTypeCases: Array<{
    name: string
    primaryTag: string
    subType: string
    valid: boolean
  }>
  relationCases: Array<{
    name: string
    elementKeys: string[]
    relations: Array<{
      key: string
      kind: string
      operands: Array<{ kind: string; key: string }>
    }>
    valid: boolean
    expressions?: Record<string, string>
    normalizedExpressions?: Record<string, string>
  }>
}

function loadSharedVectors(): SharedVectors {
  let directory = process.cwd()
  for (let depth = 0; depth < 6; depth += 1) {
    const candidate = resolve(directory, 'testdata/annotation/shared-rules.json')
    if (existsSync(candidate)) {
      return JSON.parse(readFileSync(candidate, 'utf8')) as SharedVectors
    }
    const parent = resolve(directory, '..')
    if (parent === directory) {
      break
    }
    directory = parent
  }
  throw new Error('未找到 testdata/annotation/shared-rules.json')
}

const sharedVectors = loadSharedVectors()

describe('共享标注规则向量（008/009/014/015）', () => {
  it('子类型目录与后端共享向量一致', () => {
    for (const vector of sharedVectors.subTypeCases) {
      const codes = (SUB_TYPES[vector.primaryTag] ?? []).map((tag) => tag.code)
      expect(codes.includes(vector.subType)).toBe(vector.valid)
    }
  })

  it('关系原序与规范化表达式与后端共享向量一致', () => {
    const validCases = sharedVectors.relationCases.filter((vector) => vector.valid)
    expect(validCases.length).toBeGreaterThan(0)
    for (const vector of validCases) {
      const elements: TeachingElement[] = vector.elementKeys.map((key, index) => ({
        key,
        start: index,
        end: index + 1,
        primaryTag: 'IS',
      }))
      const relations: TeachingRelation[] = vector.relations.map((relation) => ({
        key: relation.key,
        kind: relation.kind as RelationKind,
        operands: relation.operands.map(
          (operand): RelationOperand => ({
            kind: operand.kind as RelationOperand['kind'],
            key: operand.key,
          }),
        ),
      }))
      expect(Object.fromEntries(buildRelationExpressions(relations, elements))).toEqual(
        vector.expressions,
      )
      expect(Object.fromEntries(buildNormalizedRelationExpressions(relations, elements))).toEqual(
        vector.normalizedExpressions,
      )
    }
  })
})

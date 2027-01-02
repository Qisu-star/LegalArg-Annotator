import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AdjudicationComparePanel from './AdjudicationComparePanel.vue'
import type { AdjudicationSubmission } from '@/domain/adjudication'

const document = {
  id: 'D1',
  name: '文书一',
  fullText: '甲乙丙丁戊己',
  reasoningStart: 0,
  reasoningEnd: 6,
}

function submission(
  versionId: string,
  overrides: Partial<AdjudicationSubmission> = {},
): AdjudicationSubmission {
  return {
    versionId,
    authorId: `U-${versionId}`,
    authorName: `标注员${versionId}`,
    submittedAt: '2027-01-02T10:00:00',
    stage: 'cutting',
    ...overrides,
  }
}

describe('AdjudicationComparePanel（版本对比与差异高亮）', () => {
  it('切割：并排显示两个版本的单元、原文摘录与差异边界高亮', async () => {
    const submissions = [
      submission('V1', {
        units: [
          { key: 'K1', seq: 1, start: 0, end: 2 },
          { key: 'K2', seq: 2, start: 2, end: 4 },
          { key: 'K3', seq: 3, start: 4, end: 6 },
        ],
      }),
      submission('V2', {
        units: [
          { key: 'K1', seq: 1, start: 0, end: 2 },
          { key: 'K2B', seq: 2, start: 2, end: 6 },
        ],
      }),
    ]
    const wrapper = mount(AdjudicationComparePanel, {
      props: {
        stage: 'cutting',
        document,
        submissions,
        cuttingDiffs: [{ id: 'boundary:4', position: 4, versionIdsWith: ['V1'], versionIdsWithout: ['V2'] }],
        baseVersionId: 'V1',
      },
    })
    expect(wrapper.text()).toContain('版本对比')
    expect(wrapper.text()).toContain('边界位置 4：包含 标注员V1；不含 标注员V2')
    const columns = wrapper.findAll('.adj-compare-column')
    expect(columns).toHaveLength(2)
    expect(columns[0].text()).toContain('标注员V1')
    expect(columns[0].text()).toContain('基底')
    expect(columns[0].text()).toContain('甲乙')
    expect(columns[0].findAll('.adj-compare-units li')).toHaveLength(3)
    expect(columns[0].findAll('.adj-compare-units li.is-diff').length).toBeGreaterThan(0)
    expect(columns[1].findAll('.adj-compare-units li')).toHaveLength(2)
    expect((wrapper.get('[data-testid="compare-left"]').element as HTMLSelectElement).value).toBe('V1')
    expect((wrapper.get('[data-testid="compare-right"]').element as HTMLSelectElement).value).toBe('V2')
  })

  it('要素：显示两侧标签并高亮有差异的要素行', () => {
    const submissions = [
      submission('V1', {
        stage: 'element',
        elements: [
          { key: 'E1', primaryTag: 'GM', subType: 'GM-L' },
          { key: 'E2', primaryTag: 'SM', subType: 'SM-C' },
        ],
      }),
      submission('V2', {
        stage: 'element',
        elements: [
          { key: 'E1', primaryTag: 'GM', subType: 'GM-L' },
          { key: 'E2', primaryTag: 'GM', subType: 'GM-O' },
        ],
      }),
    ]
    const wrapper = mount(AdjudicationComparePanel, {
      props: {
        stage: 'element',
        document,
        submissions,
        universe: [
          { key: 'E1', seq: 1, start: 0, end: 2 },
          { key: 'E2', seq: 2, start: 2, end: 4 },
        ],
        elementDiffs: [
          {
            id: 'element:E2',
            key: 'E2',
            seq: 2,
            options: [
              { primaryTag: 'SM', subType: 'SM-C', versionIds: ['V1'] },
              { primaryTag: 'GM', subType: 'GM-O', versionIds: ['V2'] },
            ],
          },
        ],
        baseVersionId: 'V1',
      },
    })
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0].classes()).not.toContain('is-diff')
    expect(rows[1].classes()).toContain('is-diff')
    expect(rows[1].text()).toContain('SM-C')
    expect(rows[1].text()).toContain('GM-O')
    expect(wrapper.text()).toContain('P2：')
    expect(wrapper.text()).toContain('SM 个别规范判断 / SM-C 合同及合同解释')
  })

  it('关系：按规范化表达式对齐，保留录入顺序并标出差异行', () => {
    const submissions = [
      submission('V1', {
        stage: 'relation',
        relations: [
          { key: 'R1', kind: 'J', operands: [{ kind: 'element', key: 'E1' }, { kind: 'element', key: 'E2' }] },
        ],
      }),
      submission('V2', {
        stage: 'relation',
        relations: [
          { key: 'R1', kind: 'J', operands: [{ kind: 'element', key: 'E2' }, { kind: 'element', key: 'E1' }] },
          {
            key: 'R2',
            kind: 'S',
            operands: [{ kind: 'relation', key: 'R1' }, { kind: 'element', key: 'E3' }],
          },
        ],
      }),
    ]
    const wrapper = mount(AdjudicationComparePanel, {
      props: {
        stage: 'relation',
        document,
        submissions,
        universe: [
          { key: 'E1', seq: 1 },
          { key: 'E2', seq: 2 },
          { key: 'E3', seq: 3 },
        ],
        relationDiffs: [
          { id: 'relation:1', normalizedExpression: 'J(P1, P2)', versionIds: ['V1', 'V2'] },
          { id: 'relation:2', normalizedExpression: 'S(J(P1, P2), P3)', versionIds: ['V2'] },
        ],
        baseVersionId: 'V1',
      },
    })
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('J(P1, P2)')
    expect(rows[0].text()).toContain('J(P2, P1)')
    expect(rows[1].classes()).toContain('is-diff')
    expect(rows[1].text()).toContain('S(J(P1, P2), P3)')
    expect(rows[1].text()).toContain('—')
    expect(wrapper.text()).toContain('S(J(P1, P2), P3)：标注员V2')
  })

  it('仅一份提交时提示没有两两对比但仍可查看', () => {
    const wrapper = mount(AdjudicationComparePanel, {
      props: {
        stage: 'cutting',
        document,
        submissions: [
          submission('V1', {
            units: [{ key: 'K1', seq: 1, start: 0, end: 6 }],
          }),
        ],
        baseVersionId: 'V1',
      },
    })
    expect(wrapper.text()).toContain('当前仅有一份提交，不存在两两对比')
    expect(wrapper.findAll('.adj-compare-column')).toHaveLength(2)
  })
})

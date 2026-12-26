import { flushPromises, mount, RouterLinkStub, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import TaskCreationView from './TaskCreationView.vue'
import { resetWorkspaceMock, workspaceMock } from '@/mocks/workspace'

let wrapper: VueWrapper | null = null

beforeEach(() => {
  resetWorkspaceMock()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

async function mountView() {
  wrapper = mount(TaskCreationView, { global: { stubs: { RouterLink: RouterLinkStub } } })
  await flushPromises()
  return wrapper
}

async function clickNext(view: VueWrapper) {
  await view.get('[data-testid="wizard-next"]').trigger('click')
  await flushPromises()
}

describe('TaskCreationView（Spec 004 UI 模板）', () => {
  it('未填写任务名称时停留在当前步骤并显示关联错误', async () => {
    const w = await mountView()

    expect(w.get('.wizard-steps li.is-active').text()).toContain('选择指南')
    await clickNext(w)

    expect(w.get('.wizard-steps li.is-active').text()).toContain('选择指南')
    expect(w.get('[role="alert"]').text()).toContain('请填写任务名称')
  })

  it('完成五步向导：提取裁判理由、分配人员并创建任务', async () => {
    const w = await mountView()
    const candidates = await workspaceMock.listAssignableUsers()

    await w.get('[data-testid="task-name"]').setValue('违约金调减争议标注')
    await clickNext(w)
    expect(w.get('.wizard-steps li.is-active').text()).toContain('导入文书')

    await w.findAll('button').find((button) => button.text().includes('填入示例文书'))!.trigger('click')
    await clickNext(w)
    expect(w.get('.wizard-steps li.is-active').text()).toContain('提取裁判理由')

    await w.get('[data-testid="extract-reasoning"]').trigger('click')
    await flushPromises()
    expect((w.get('[data-testid="reasoning-text"]').element as HTMLTextAreaElement).value).toContain('当事人一方不履行合同义务')
    await clickNext(w)
    expect(w.get('.wizard-steps li.is-active').text()).toContain('分配人员')

    const annotatorA = candidates.find((candidate) => candidate.username === 'user01')!
    const annotatorB = candidates.find((candidate) => candidate.username === 'teacher01')!
    const adjudicator = candidates.find((candidate) => candidate.username === 'expert01')!
    const expert = candidates.find((candidate) => candidate.username === 'teacher02')!
    await w.get(`[data-annotator="${annotatorA.username}"]`).setValue(true)
    await w.get(`[data-annotator="${annotatorB.username}"]`).setValue(true)
    await w.get('[data-testid="adjudicator-select"]').setValue(adjudicator.id)
    await w.get('[data-testid="expert-select"]').setValue(expert.id)
    await clickNext(w)
    expect(w.get('.wizard-steps li.is-active').text()).toContain('确认创建')

    const summary = w.get('.summary-list').text()
    expect(summary).toContain('违约金调减争议标注')
    expect(summary).toContain('法律论证结构标注指南 v1.2')
    expect(summary).toContain('陈一鸣、周予安')
    expect(summary).toContain('沈嘉')

    await w.get('[data-testid="create-task"]').trigger('click')
    await flushPromises()
    expect(w.get('.creation-success').text()).toContain('任务已创建')
    expect(w.get('.creation-success').text()).toContain('违约金调减争议标注')
    expect(w.get('.creation-success').text()).toContain('切割标注')
  })

  it('标注员不足两人时不能进入确认步骤', async () => {
    const w = await mountView()
    const candidates = await workspaceMock.listAssignableUsers()

    await w.get('[data-testid="task-name"]').setValue('人数校验任务')
    await clickNext(w)
    await w.findAll('button').find((button) => button.text().includes('填入示例文书'))!.trigger('click')
    await clickNext(w)
    await w.get('[data-testid="extract-reasoning"]').trigger('click')
    await flushPromises()
    await clickNext(w)

    const onlyAnnotator = candidates.find((candidate) => candidate.username === 'user01')!
    const adjudicator = candidates.find((candidate) => candidate.username === 'expert01')!
    await w.get(`[data-annotator="${onlyAnnotator.username}"]`).setValue(true)
    await w.get('[data-testid="adjudicator-select"]').setValue(adjudicator.id)
    await clickNext(w)

    expect(w.get('.wizard-steps li.is-active').text()).toContain('分配人员')
    expect(w.get('[role="alert"]').text()).toContain('至少选择 2 名不同的标注员')
  })
})

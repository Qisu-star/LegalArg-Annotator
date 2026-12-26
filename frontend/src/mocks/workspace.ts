/**
 * 阶段 1 UI 模板的合成 mock 数据与异步边界。
 * B（004/005）与 C（002/003）接线时用真实 API/DTO 替换本模块的调用，
 * 页面结构、状态与样式保持不变。所有姓名、案名与内容均为合成演示数据。
 */
export type RolePermission = 'student' | 'teacher' | 'expert'

export interface WorkspaceUser {
  id: string
  username: string
  displayName: string | null
  accountType: 'normal' | 'admin'
  permissions: RolePermission[]
  createdAt: string
}

export interface AssignableUser {
  id: string
  username: string
  displayName: string | null
  expertEligible: boolean
}

export interface GuideItem {
  id: string
  name: string
  version: string
  used: boolean
  createdBy: string
  createdAt: string
  summary: string
  content: string
  tags: string[]
}

export interface MyTaskAction {
  key: 'annotate' | 'adjudicate' | 'comments' | 'result' | 'export'
  label: string
  enabled: boolean
  reason?: string
}

export interface MyTask {
  id: string
  name: string
  creator: string
  participants: string
  roles: string[]
  status: 'in_progress' | 'completed'
  stageSummary: string
  updatedAt: string
  actions: MyTaskAction[]
}

export interface ExportBrief {
  format: string
  status: 'completed' | 'running' | 'failed'
  createdAt: string
}

export interface ManagedTask {
  id: string
  name: string
  creator: string
  annotators: string[]
  adjudicator: string
  expert: string | null
  status: 'in_progress' | 'completed'
  createdAt: string
  exports: ExportBrief[]
}

export interface CreateTaskPayload {
  name: string
  guideId: string
  guideName: string
  documentName: string
  fullText: string
  reasoningStart: number
  reasoningEnd: number
  reasoningText: string
  annotatorIds: string[]
  adjudicatorId: string
  expertId: string | null
}

export interface ExtractionResult {
  start: number
  end: number
  text: string
  warnings: string[]
}

export interface GuideDraft {
  name: string
  version: string
  content: string
  tags: string[]
  sourceFileName?: string
}

const demoId = (n: number) => `01J${String(n).padStart(23, '0')}`

const seedUsers: WorkspaceUser[] = [
  { id: demoId(1), username: 'user01', displayName: '陈一鸣', accountType: 'normal', permissions: [], createdAt: '2026-12-20 09:10' },
  { id: demoId(2), username: 'teacher01', displayName: '周予安', accountType: 'normal', permissions: ['teacher'], createdAt: '2026-12-20 09:12' },
  { id: demoId(3), username: 'student01', displayName: '苏明', accountType: 'normal', permissions: ['student'], createdAt: '2026-12-20 09:15' },
  { id: demoId(4), username: 'expert01', displayName: '顾言', accountType: 'normal', permissions: ['expert'], createdAt: '2026-12-20 09:20' },
  { id: demoId(5), username: 'teacher02', displayName: '沈嘉', accountType: 'normal', permissions: ['teacher', 'expert'], createdAt: '2026-12-20 09:25' },
  { id: demoId(6), username: 'admin', displayName: '平台管理员', accountType: 'admin', permissions: [], createdAt: '2026-12-19 18:00' },
]

const seedGuides: GuideItem[] = [
  {
    id: demoId(101),
    name: '法律论证结构标注指南',
    version: 'v1.2',
    used: true,
    createdBy: '平台管理员',
    createdAt: '2026-12-20 10:00',
    summary: '标注口径总则：要素、关系与论证结构的基本约定。',
    content:
      '一、标注对象\n以裁判文书裁判理由部分中的论证结构为对象，按语义完整的原则划分切割单元。\n\n二、标注口径\n命题要素按一级标签与二级标签记录；关系使用支持、反对、匹配、组合、同一五类表达式，保持嵌套层级完整。\n\n三、一致性要求\n切割阶段按边界集合的一致性进行评估；标注与裁定均不得丢失原文或改变原意。',
    tags: ['非命题要素', '命题要素 / GM / SM', '支持（S）', '反对（A）', '匹配（M）', '组合（J）', '同一（I）'],
  },
  {
    id: demoId(102),
    name: '裁判文书说理要素标签手册',
    version: 'v0.9',
    used: false,
    createdBy: '平台管理员',
    createdAt: '2026-12-23 15:30',
    summary: '面向命题要素的标签与子类型速查，可用于课堂练习。',
    content:
      '本手册整理命题要素的常用标签与子类型。GM 用于描述一般命题，SM 用于描述具体命题；使用时应结合上下文判断，不以外观句式替代语义分析。',
    tags: ['命题要素 / GM', '命题要素 / SM', '示例对照', '常见误用'],
  },
  {
    id: demoId(103),
    name: '关系表达式标注规范',
    version: 'v1.0',
    used: true,
    createdBy: '平台管理员',
    createdAt: '2026-12-24 11:20',
    summary: '关系运算符的元数、方向、嵌套与规范化约定。',
    content:
      'S（支持）与 A（反对）为二元有向关系，M（匹配）为个别到一般的有向关系；J（组合）与 I（同一）为至少两个操作数的无向关系。比较差异时使用规范化表达式，界面与导出保留录入顺序。',
    tags: ['S / A / M', 'J / I', '嵌套表达式', '规范化'],
  },
]

const seedMyTasks: MyTask[] = [
  {
    id: demoId(201),
    name: '网络服务合同违约金调减争议',
    creator: '陈一鸣',
    participants: '周予安、苏明、顾言、沈嘉',
    roles: ['创建者', '标注员'],
    status: 'in_progress',
    stageSummary: '切割标注 · 第 2 份文书待提交',
    updatedAt: '2026-12-25 16:40',
    actions: [
      { key: 'annotate', label: '进入切割标注', enabled: true },
      { key: 'result', label: '查看结果', enabled: false, reason: '任务尚未完成' },
    ],
  },
  {
    id: demoId(202),
    name: '物业收益归属与业主共有权',
    creator: '周予安',
    participants: '陈一鸣、沈嘉、顾言',
    roles: ['裁定者'],
    status: 'in_progress',
    stageSummary: '要素标注 · 待裁定',
    updatedAt: '2026-12-25 14:05',
    actions: [
      { key: 'adjudicate', label: '进入要素裁定', enabled: true },
      { key: 'comments', label: '查看批注', enabled: false, reason: '当前裁定尚未打回' },
    ],
  },
  {
    id: demoId(203),
    name: '房屋租赁合同解除权行使期限',
    creator: '周予安',
    participants: '陈一鸣、苏明、顾言',
    roles: ['标注员'],
    status: 'completed',
    stageSummary: '全部文书已完成 · 结果已冻结',
    updatedAt: '2026-12-24 18:20',
    actions: [
      { key: 'result', label: '查看结果', enabled: true },
      { key: 'export', label: '导出数据', enabled: true },
    ],
  },
  {
    id: demoId(204),
    name: '侵权责任因果关系论证练习',
    creator: '苏明',
    participants: '陈一鸣、周予安、顾言、沈嘉',
    roles: ['标注员'],
    status: 'in_progress',
    stageSummary: '切割标注 · 已被打回，待重新标注',
    updatedAt: '2026-12-25 11:30',
    actions: [
      { key: 'comments', label: '查看批注', enabled: true },
      { key: 'annotate', label: '重新标注', enabled: true },
    ],
  },
]

const seedManagedTasks: ManagedTask[] = [
  {
    id: demoId(301),
    name: '网络服务合同违约金调减争议',
    creator: '陈一鸣',
    annotators: ['周予安', '苏明'],
    adjudicator: '顾言',
    expert: '沈嘉',
    status: 'in_progress',
    createdAt: '2026-12-24 14:20',
    exports: [],
  },
  {
    id: demoId(302),
    name: '房屋租赁合同解除权行使期限',
    creator: '周予安',
    annotators: ['陈一鸣', '苏明'],
    adjudicator: '顾言',
    expert: null,
    status: 'completed',
    createdAt: '2026-12-22 09:35',
    exports: [
      { format: 'XLSX', status: 'completed', createdAt: '2026-12-24 18:25' },
      { format: 'PNG', status: 'completed', createdAt: '2026-12-24 18:30' },
    ],
  },
  {
    id: demoId(303),
    name: '物业收益归属与业主共有权',
    creator: '陈一鸣',
    annotators: ['周予安', '沈嘉'],
    adjudicator: '顾言',
    expert: null,
    status: 'in_progress',
    createdAt: '2026-12-23 11:10',
    exports: [],
  },
  {
    id: demoId(304),
    name: '侵权责任因果关系论证练习',
    creator: '苏明',
    annotators: ['陈一鸣', '周予安'],
    adjudicator: '顾言',
    expert: '沈嘉',
    status: 'completed',
    createdAt: '2026-12-21 16:45',
    exports: [{ format: 'JSON', status: 'completed', createdAt: '2026-12-24 10:05' }],
  },
  {
    id: demoId(305),
    name: '消费者格式条款提示义务争议',
    creator: '周予安',
    annotators: ['陈一鸣', '苏明'],
    adjudicator: '顾言',
    expert: null,
    status: 'in_progress',
    createdAt: '2026-12-25 09:50',
    exports: [],
  },
]

export const SAMPLE_DOCUMENT = {
  name: '网络服务合同纠纷案裁判文书（合成分段示例）',
  fullText:
    '某某网络科技有限公司与王某网络服务合同纠纷一案，本院受理后依法适用简易程序公开开庭进行了审理。\n\n本院认为，当事人一方不履行合同义务或者履行合同义务不符合约定的，应当承担继续履行、采取补救措施或者赔偿损失等违约责任。本案中，王某未在约定期限内完成服务费支付，其行为已构成违约；网络公司主张的违约金明显高于实际损失，应当结合合同履行情况、当事人过错程度及预期利益等因素综合衡量。\n\n判决如下：一、被告王某于本判决生效之日起十日内向原告支付服务费四千元；二、驳回原告的其他诉讼请求。',
}

let users = seedUsers.map((user) => ({ ...user, permissions: [...user.permissions] }))
let guides = seedGuides.map((guide) => ({ ...guide, tags: [...guide.tags] }))
let publishedGuideSequence = 0
let createdTaskSequence = 0

export function resetWorkspaceMock() {
  users = seedUsers.map((user) => ({ ...user, permissions: [...user.permissions] }))
  guides = seedGuides.map((guide) => ({ ...guide, tags: [...guide.tags] }))
  publishedGuideSequence = 0
  createdTaskSequence = 0
}

const pause = () => Promise.resolve()

export async function listUsers(): Promise<WorkspaceUser[]> {
  await pause()
  return users.map((user) => ({ ...user, permissions: [...user.permissions] }))
}

export async function updateUserPermissions(id: string, permissions: RolePermission[]): Promise<WorkspaceUser> {
  await pause()
  const user = users.find((item) => item.id === id)
  if (!user) throw new Error('用户不存在')
  if (user.accountType === 'admin') throw new Error('管理员账号不可修改权限位')
  user.permissions = [...permissions]
  return { ...user, permissions: [...user.permissions] }
}

export async function listGuides(): Promise<GuideItem[]> {
  await pause()
  return guides.map((guide) => ({ ...guide, tags: [...guide.tags] }))
}

export async function extractGuideTags(content: string): Promise<string[]> {
  await pause()
  if (!content.trim()) throw new Error('请先提供指南文本')
  const candidates = ['非命题要素', '命题要素 / GM / SM', '支持（S）', '反对（A）', '匹配（M）', '组合（J）', '同一（I）']
  return content.includes('关系') ? candidates : candidates.slice(0, 2)
}

export async function publishGuide(draft: GuideDraft): Promise<GuideItem> {
  await pause()
  if (!draft.name.trim() || !draft.version.trim() || !draft.content.trim() || draft.tags.length === 0) {
    throw new Error('请完整填写名称、版本、指南文本与标签体系')
  }
  publishedGuideSequence += 1
  const guide: GuideItem = {
    id: demoId(150 + publishedGuideSequence),
    name: draft.name.trim(),
    version: draft.version.trim(),
    used: false,
    createdBy: '平台管理员',
    createdAt: '2026-12-26 23:30',
    summary: draft.content.trim().slice(0, 48),
    content: draft.content.trim(),
    tags: [...draft.tags],
  }
  guides = [guide, ...guides]
  return { ...guide, tags: [...guide.tags] }
}

export async function listMyTasks(): Promise<MyTask[]> {
  await pause()
  return seedMyTasks.map((task) => ({ ...task, roles: [...task.roles], actions: task.actions.map((action) => ({ ...action })) }))
}

export async function listManagedTasks(): Promise<ManagedTask[]> {
  await pause()
  return seedManagedTasks.map((task) => ({
    ...task,
    annotators: [...task.annotators],
    exports: task.exports.map((record) => ({ ...record })),
  }))
}

export async function listAssignableUsers(): Promise<AssignableUser[]> {
  await pause()
  return users
    .filter((user) => user.accountType === 'normal')
    .map((user) => ({
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      expertEligible: user.permissions.includes('expert'),
    }))
}

export async function extractReasoning(fullText: string): Promise<ExtractionResult> {
  await pause()
  const startMarker = '本院认为'
  const endMarker = '判决如下'
  const markerIndex = fullText.indexOf(startMarker)
  if (markerIndex < 0) {
    return {
      start: 0,
      end: fullText.length,
      text: fullText,
      warnings: ['未找到“本院认为”起始标记，已保留全文，请人工确认范围。'],
    }
  }
  const rawStart = markerIndex + startMarker.length
  const endIndex = fullText.indexOf(endMarker, rawStart)
  const rawEnd = endIndex >= 0 ? endIndex : fullText.length
  let start = rawStart
  let end = rawEnd
  while (start < rawEnd && /\s/.test(fullText[start])) start += 1
  while (end > start && /\s/.test(fullText[end - 1])) end -= 1
  return {
    start,
    end,
    text: fullText.slice(start, end),
    warnings: endIndex < 0 ? ['未找到“判决如下”结束标记，已选至全文末尾，请人工核对。'] : [],
  }
}

export async function createTask(payload: CreateTaskPayload): Promise<{ id: string; name: string; status: 'in_progress' }> {
  await pause()
  createdTaskSequence += 1
  return { id: demoId(400 + createdTaskSequence), name: payload.name, status: 'in_progress' }
}

export const workspaceMock = {
  listUsers,
  updateUserPermissions,
  listGuides,
  extractGuideTags,
  publishGuide,
  listMyTasks,
  listManagedTasks,
  listAssignableUsers,
  extractReasoning,
  createTask,
}

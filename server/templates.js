/**
 * 场景模板库：/new 与落地页共用。kind 决定跳到哪个模块。
 */
export const TEMPLATES = [
  {
    id: 'tpl-dinner',
    kind: 'decision',
    title: '周五晚上吃什么',
    description: '多人用餐场景：参与者各自排序偏好，按两两对比选出多数人可接受的选项。',
    method: 'ranking',
    options: ['火锅', '烧烤', '日料', '川菜小馆', '随便点外卖'],
    tags: ['下班后', '宿舍', '朋友'],
    settingsHint: { anonymity: 'none', deadlineHours: 3 }
  },
  {
    id: 'tpl-trip',
    kind: 'decision',
    title: '十一去哪儿玩',
    description: '预算、体力、请假天数都不一样？排序投票让「大家都能接受」的方案浮出来。',
    method: 'ranking',
    options: ['青岛看海', '成都吃辣', '云南发发呆', '就在本地露营', '各回各家'],
    tags: ['旅行', '长假', '家庭'],
    settingsHint: { anonymity: 'partial', deadlineHours: 72, guestAllowed: true }
  },
  {
    id: 'tpl-team-building',
    kind: 'decision',
    title: '季度团建方案',
    description: '团队活动场景：参与者分配预算点数表达偏好强度，结果反映投入意愿而非人数。',
    method: 'budget',
    options: ['剧本杀', '郊区徒步', '密室逃脱', '烧烤露营', '桌游 + 火锅'],
    tags: ['团队', '行政', 'HR'],
    settingsHint: { anonymity: 'full', deadlineHours: 48 }
  },
  {
    id: 'tpl-naming',
    kind: 'decision',
    title: '新品名字怎么选',
    description: '品牌命名场景：把候选名以排序方式发给真实用户，聚合偏好结果优于内部讨论。',
    method: 'ranking',
    options: ['候选名 A', '候选名 B', '候选名 C', '候选名 D', '候选名 E'],
    tags: ['品牌', '调研', 'B 端'],
    settingsHint: { anonymity: 'full', deadlineHours: 120, guestAllowed: true }
  },
  {
    id: 'tpl-move',
    kind: 'decision',
    title: '要不要换这套房',
    description: '双选项表决场景：设置法定人数与通过门槛，并区分赞成、反对与弃权。',
    method: 'yes_no',
    options: ['租这套', '再看看', '弃权'],
    tags: ['租房', '家庭', '重大决定'],
    settingsHint: { anonymity: 'partial', threshold: 'supermajority', quorumPct: 70 }
  },
  {
    id: 'tpl-values',
    kind: 'decision',
    title: '社团换届表决',
    description: '章程类表决场景：要求法定人数与 2/3 门槛，未达门槛不出结论。',
    method: 'yes_no',
    options: ['赞成', '反对', '弃权'],
    tags: ['社团', '治理', '表决'],
    settingsHint: { anonymity: 'full', threshold: 'supermajority', quorumPct: 60 }
  },
  {
    id: 'tpl-boolean',
    kind: 'decision',
    title: '周末要不要加班',
    description: '批准投票场景：参与者勾选可接受的选项，结果反映可接受度而非单一第一选择。',
    method: 'approval',
    options: ['周六上午', '周日下午', '都不加班', '都行'],
    tags: ['团队', '排期'],
    settingsHint: { anonymity: 'none', deadlineHours: 24 }
  },
  {
    id: 'tpl-score',
    kind: 'decision',
    title: '候选方案打分',
    description: '方案评审场景：参与者对每个方案打 0–100 分，按均值与中位数排名。',
    method: 'score',
    options: ['方案一', '方案二', '方案三', '方案四'],
    tags: ['评审', '设计', '选型'],
    settingsHint: { anonymity: 'partial', deadlineHours: 48 }
  },
  {
    id: 'tpl-aa',
    kind: 'split',
    splitKind: 'bill',
    title: '旅行 AA 分账',
    description: '旅行分账场景：录入垫付与参与范围，输出转账笔数最少的结清方案。',
    tags: ['旅行', 'AA', '分账']
  },
  {
    id: 'tpl-rent',
    kind: 'split',
    splitKind: 'rent',
    title: '合租房租怎么分',
    description: '合租分摊场景：按房间价值权重分摊租金，合计精确到分。',
    tags: ['合租', '房租', '公平']
  },
  {
    id: 'tpl-assign',
    kind: 'split',
    splitKind: 'assign',
    title: '车位 / 工位怎么分',
    description: '物品分配场景：按偏好顺序分配，并给出零眼红（envy-free）检验结论。',
    tags: ['分配', '车位', '工位']
  },
  {
    id: 'tpl-shift',
    kind: 'schedule',
    title: '宿舍值日排班',
    description: '宿舍值日场景：录入成员不可用时间与班次上下限，输出均衡的轮值表。',
    tags: ['宿舍', '值日', '排班']
  },
  {
    id: 'tpl-duty',
    kind: 'schedule',
    title: '门店 / 值班排班',
    description: '门店排班场景：录入成员可用性与班次上限，由约束求解输出满足硬约束的班表。',
    tags: ['门店', '值班', '团队']
  }
];

/**
 * 返回内置场景模板的浅拷贝列表，避免调用方修改模块常量。
 * @returns {Array<object>} 模板列表
 */
export function templatesDto() {
  return TEMPLATES.map((t) => ({ ...t }));
}

#!/usr/bin/env node
/**
 * 示例数据播种脚本。
 * 用法：
 *   node scripts/seed.js            # 在 data/dingle.db 里播种（幂等：先清掉自己造的示例数据）
 *   DINGLE_DB=data/demo.db node scripts/seed.js
 * 说明：只清理 seed 自己创建的数据（邮箱后缀 @dingle.app 的用户及其空间/决策），不动真实用户数据。
 */
import { randomUUID } from 'node:crypto';
import { get, all, run } from '../server/db.js';
import { hashPassword } from '../server/auth.js';
import { computeResult } from '../server/service/decision.js';
import { computeSplit } from '../server/engine/fairness.js';
import { solveSchedule } from '../server/engine/schedule.js';

const DEMO_DOMAIN = '@dingle.app';
const PASSWORD = 'dingle2026';

/* 可复现随机数 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261215);

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const hoursAgo = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const hoursLater = (h) => new Date(Date.now() + h * 3600_000).toISOString();

/* ------------------------------ 清理 ------------------------------ */
function cleanup() {
  const users = all('SELECT id FROM users WHERE email LIKE ?', `%${DEMO_DOMAIN}`);
  const ids = users.map((u) => u.id);
  if (!ids.length) return 0;
  const ph = ids.map(() => '?').join(',');
  const decisions = all(`SELECT id FROM decisions WHERE owner_id IN (${ph})`, ...ids).map((d) => d.id);
  for (const id of decisions) {
    run('DELETE FROM ballots WHERE decision_id = ?', id);
    run('DELETE FROM participants WHERE decision_id = ?', id);
    run('DELETE FROM decisions WHERE id = ?', id);
  }
  const spaces = all(`SELECT id FROM spaces WHERE owner_id IN (${ph})`, ...ids).map((s) => s.id);
  for (const id of spaces) {
    run('DELETE FROM invites WHERE space_id = ?', id);
    run('DELETE FROM space_members WHERE space_id = ?', id);
    run('DELETE FROM decisions WHERE space_id = ?', id);
    run('DELETE FROM spaces WHERE id = ?', id);
  }
  run(`DELETE FROM splits WHERE owner_id IN (${ph})`, ...ids);
  run(`DELETE FROM schedules WHERE owner_id IN (${ph})`, ...ids);
  run(`DELETE FROM sessions WHERE user_id IN (${ph})`, ...ids);
  run(`DELETE FROM space_members WHERE user_id IN (${ph})`, ...ids);
  run(`DELETE FROM events WHERE actor IN (${ph})`, ...ids);
  run(`DELETE FROM users WHERE id IN (${ph})`, ...ids);
  return ids.length;
}

/* ------------------------------ 用户 ------------------------------ */
function makeUser({ email, name, avatar, plan = 'free', createdAt = hoursAgo(24 * 40) }) {
  const id = randomUUID();
  run(
    'INSERT INTO users (id, email, name, pass_hash, avatar, plan, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id,
    email,
    name,
    hashPassword(PASSWORD),
    avatar,
    plan,
    createdAt
  );
  return id;
}

/* ------------------------------ 空间 ------------------------------ */
function makeSpace({ name, purpose, ownerId, members, createdAt }) {
  const id = randomUUID();
  run(
    'INSERT INTO spaces (id, name, purpose, owner_id, created_at) VALUES (?, ?, ?, ?, ?)',
    id,
    name,
    purpose,
    ownerId,
    createdAt
  );
  members.forEach((m, i) => {
    run(
      'INSERT INTO space_members (space_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)',
      id,
      m.id,
      i === 0 ? 'owner' : m.role || 'member',
      hoursAgo(24 * 30 - i * 12)
    );
  });
  return id;
}

/* ------------------------------ 决策 ------------------------------ */
const decisionIds = {};

function makeDecision({
  key,
  spaceId = null,
  ownerId,
  title,
  description,
  method,
  optionLabels,
  settings = {},
  createdAt,
  voters,
  ballotFactory,
  closedAfterHours = null,
  status = 'open'
}) {
  const id = randomUUID();
  const options =
    method === 'yes_no'
      ? [
          { id: 'yes', label: '赞成', note: '' },
          { id: 'no', label: '反对', note: '' },
          { id: 'abstain', label: '弃权', note: '' }
        ]
      : optionLabels.map((label, i) => ({ id: `o${i + 1}`, label, note: '' }));

  const fullSettings = {
    anonymity: 'none',
    deadline: null,
    allowChange: true,
    visibility: spaceId ? 'space' : 'link',
    liveResult: true,
    quorumPct: 0,
    threshold: 'majority',
    weightMode: 'equal',
    guestAllowed: true,
    maxPoints: 100,
    showWhoNotVoted: true,
    ...settings
  };
  if (status === 'open' && !fullSettings.deadline) {
    fullSettings.deadline = hoursLater(24 + Math.floor(rand() * 60));
  }

  run(
    `INSERT INTO decisions (id, space_id, owner_id, title, description, method, options_json, settings_json, status, deadline, created_at, closed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    spaceId,
    ownerId,
    title,
    description,
    method,
    JSON.stringify(options),
    JSON.stringify(fullSettings),
    status,
    fullSettings.deadline,
    createdAt,
    null
  );

  // 创建者自动成为参与者
  const participants = [{ id: randomUUID(), name: '阿航', weight: 1, userId: ownerId, joinedAt: createdAt }];
  voters
    .filter((v) => v.id !== ownerId)
    .forEach((v, i) => {
      const nameOf =
        v.name || (v.id ? get('SELECT name FROM users WHERE id = ?', v.id)?.name : null) || `参与者${i + 1}`;
      participants.push({
        id: randomUUID(),
        name: nameOf,
        weight: 1,
        userId: null,
        guestKey: `g_seed_${id.slice(0, 6)}_${i}`,
        joinedAt: new Date(Date.parse(createdAt) + (i + 1) * 900_000).toISOString()
      });
    });

  for (const p of participants) {
    run(
      'INSERT INTO participants (id, decision_id, user_id, guest_key, name, weight, joined_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      p.id,
      id,
      p.userId,
      p.guestKey || null,
      p.name,
      p.weight,
      p.joinedAt
    );
  }

  // 投票：open 状态留 1–2 人没投，closed 状态基本投满
  const votersToVote =
    status === 'closed' ? participants : participants.slice(0, Math.max(1, participants.length - 1));
  votersToVote.forEach((p, idx) => {
    const payload = ballotFactory(options, idx);
    if (!payload) return;
    run(
      'INSERT INTO ballots (id, decision_id, participant_id, payload_json, revision, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)',
      randomUUID(),
      id,
      p.id,
      JSON.stringify(payload),
      new Date(Date.parse(p.joinedAt) + 1_200_000).toISOString(),
      new Date(Date.parse(p.joinedAt) + 1_200_000).toISOString()
    );
  });

  if (status === 'closed') {
    const closedAt =
      closedAfterHours != null
        ? new Date(Date.parse(createdAt) + closedAfterHours * 3600_000).toISOString()
        : hoursAgo(2);
    run('UPDATE decisions SET status = ?, closed_at = ? WHERE id = ?', 'closed', closedAt, id);
    const closedRow = get('SELECT * FROM decisions WHERE id = ?', id);
    const result = computeResult(closedRow);
    run('UPDATE decisions SET result_json = ? WHERE id = ?', JSON.stringify(result), id);
  }

  run(
    'INSERT INTO events (at, actor, kind, ref_type, ref_id, data_json) VALUES (?, ?, ?, ?, ?, ?)',
    createdAt,
    ownerId,
    'decision.create',
    'decision',
    id,
    JSON.stringify({ method })
  );
  decisionIds[key] = id;
  return id;
}

/* ------------------------------ 票型 ------------------------------ */
function rankingBallot(bias = 0.55) {
  return (options) => {
    const labels = options.map((o) => o.label);
    const weighted = shuffle(
      labels
        .map((l, i) => ({ l, w: i === 0 ? bias + 0.4 : i === 1 ? bias : 0.2 + rand() * 0.3 }))
        .sort((a, b) => b.w - a.w)
        .map((x) => x.l)
    );
    // 把第一顺位留给热门项
    const hot = options[0].label;
    const rest = weighted.filter((l) => l !== hot);
    return { ranked: [hot, ...rest].map((l) => options.find((o) => o.label === l).id) };
  };
}

function singleChoiceBallot(favorIdx = 0) {
  return (options, idx) => {
    if (idx % 5 === 3 && options.length > 2) {
      return { optionId: options[2].id };
    }
    return { optionId: options[favorIdx % options.length].id };
  };
}

function approvalBallot() {
  return (options, idx) => {
    const n = 1 + (idx % Math.max(1, options.length - 1));
    return { optionIds: options.slice(0, n).map((o) => o.id) };
  };
}

function scoreBallot() {
  return (options, idx) => {
    const scores = {};
    options.forEach((o, i) => {
      const base = 95 - i * 16 - ((idx * 3) % 9);
      scores[o.id] = Math.max(5, Math.min(100, Math.round(base)));
    });
    return { scores };
  };
}

function budgetBallot() {
  return (options, idx) => {
    const allocations = {};
    let left = 100;
    options.forEach((o, i) => {
      const v = i === options.length - 1 ? left : Math.min(left, 10 + ((i * 17 + idx * 9) % 45));
      if (v > 0) allocations[o.id] = v;
      left -= v;
    });
    if (left > 0) allocations[options[0].id] = (allocations[options[0].id] || 0) + left;
    return { allocations };
  };
}

function yesNoBallot(approveRatio = 0.8) {
  return () => {
    const r = rand();
    if (r < 0.06) return { choice: 'abstain' };
    return { choice: r < approveRatio ? 'yes' : 'no' };
  };
}

/* ------------------------------ 主流程 ------------------------------ */
const removed = cleanup();

const users = {
  hang: makeUser({ email: `demo${DEMO_DOMAIN}`, name: '阿航', avatar: 'd1', plan: 'pro' }),
  miao: makeUser({ email: `miao${DEMO_DOMAIN}`, name: '小妙', avatar: 'd2' }),
  laowang: makeUser({ email: `wang${DEMO_DOMAIN}`, name: '老王', avatar: 'd3' }),
  azhe: makeUser({ email: `zhe${DEMO_DOMAIN}`, name: '阿哲', avatar: 'd4' }),
  xiaolin: makeUser({ email: `lin${DEMO_DOMAIN}`, name: '小林', avatar: 'd5' }),
  chen: makeUser({ email: `chen${DEMO_DOMAIN}`, name: '陈老师', avatar: 'd6' }),
  zhang: makeUser({ email: `zhang${DEMO_DOMAIN}`, name: '张姐', avatar: 'd7' }),
  li: makeUser({ email: `li${DEMO_DOMAIN}`, name: '李工', avatar: 'd8' }),
  zhou: makeUser({ email: `zhou${DEMO_DOMAIN}`, name: '周姨', avatar: 'd2' }),
  brand: makeUser({ email: `brand${DEMO_DOMAIN}`, name: '品牌研究员', avatar: 'd5', plan: 'team' })
};

const dormMembers = [
  { id: users.hang },
  { id: users.miao },
  { id: users.laowang },
  { id: users.azhe },
  { id: users.xiaolin }
];
const clubMembers = [
  { id: users.chen },
  { id: users.hang },
  { id: users.miao },
  { id: users.azhe },
  { id: users.xiaolin },
  { id: users.li }
];
const communityMembers = [
  { id: users.zhang },
  { id: users.zhou },
  { id: users.laowang },
  { id: users.hang },
  { id: users.li },
  { id: users.chen }
];

const dormId = makeSpace({
  name: '6-302 宿舍',
  purpose: 'dorm',
  ownerId: users.hang,
  members: dormMembers,
  createdAt: hoursAgo(24 * 32)
});
const clubId = makeSpace({
  name: '设计学院辩论社',
  purpose: 'club',
  ownerId: users.chen,
  members: clubMembers,
  createdAt: hoursAgo(24 * 26)
});
const communityId = makeSpace({
  name: '城光小区 3 栋',
  purpose: 'other',
  ownerId: users.zhang,
  members: communityMembers,
  createdAt: hoursAgo(24 * 20)
});

// 邀请码
run(
  'INSERT INTO invites (code, space_id, created_by, created_at, expires_at, max_uses, uses) VALUES (?, ?, ?, ?, ?, ?, ?)',
  'J302DORM',
  dormId,
  users.hang,
  hoursAgo(48),
  hoursLater(24 * 20),
  0,
  2
);
run(
  'INSERT INTO invites (code, space_id, created_by, created_at, expires_at, max_uses, uses) VALUES (?, ?, ?, ?, ?, ?, ?)',
  'JDEBATE',
  clubId,
  users.chen,
  hoursAgo(30),
  hoursLater(24 * 30),
  0,
  0
);

/* --- 决策 --- */
makeDecision({
  key: 'dinner',
  spaceId: dormId,
  ownerId: users.hang,
  title: '周五晚上吃什么',
  description: '就这一顿，别纠结了。排个序，输的那个我也认。',
  method: 'ranking',
  optionLabels: ['火锅', '烧烤', '日料', '川菜小馆', '随便点外卖'],
  settings: { anonymity: 'none', visibility: 'link' },
  createdAt: hoursAgo(52),
  status: 'closed',
  closedAfterHours: 3,
  voters: dormMembers,
  ballotFactory: rankingBallot(0.6)
});

makeDecision({
  key: 'trip',
  spaceId: dormId,
  ownerId: users.miao,
  title: '十一去哪儿玩',
  description: '预算 1500 左右，四天三晚，投票到周四晚上。',
  method: 'ranking',
  optionLabels: ['青岛看海', '成都吃辣', '云南发发呆', '本地露营', '各回各家'],
  settings: { anonymity: 'pseudo', allowChange: true },
  createdAt: hoursAgo(26),
  voters: dormMembers,
  ballotFactory: rankingBallot(0.5)
});

makeDecision({
  key: 'teambuilding',
  spaceId: clubId,
  ownerId: users.chen,
  title: '季度团建怎么安排',
  description: '每人 100 点，按你想去的程度分。点数会决定我们订哪家。',
  method: 'budget',
  optionLabels: ['剧本杀', '郊区徒步', '密室逃脱', '烧烤露营', '桌游 + 火锅'],
  settings: { anonymity: 'full', visibility: 'link' },
  createdAt: hoursAgo(74),
  status: 'closed',
  closedAfterHours: 6,
  voters: clubMembers,
  ballotFactory: budgetBallot()
});

makeDecision({
  key: 'charter',
  spaceId: clubId,
  ownerId: users.chen,
  title: '章程修订表决：换届任期由一年改为两年',
  description: '按社团章程，需 2/3 赞成且参与率不低于 60% 才通过。',
  method: 'yes_no',
  optionLabels: [],
  settings: { anonymity: 'full', threshold: 'supermajority', quorumPct: 60, visibility: 'link' },
  createdAt: hoursAgo(120),
  status: 'closed',
  closedAfterHours: 12,
  voters: clubMembers,
  ballotFactory: yesNoBallot(0.86)
});

makeDecision({
  key: 'packaging',
  spaceId: null,
  ownerId: users.brand,
  title: '包装方案测试：三款主视觉你更买哪个',
  description: '我们在做一款冷萃茶，请按你的真实喜好排序（匿名，不留联系方式）。',
  method: 'ranking',
  optionLabels: ['方案 A：山雾', '方案 B：茶田', '方案 C：冰块几何', '方案 D：手写体'],
  settings: { anonymity: 'full', guestAllowed: true, visibility: 'link' },
  createdAt: hoursAgo(96),
  status: 'closed',
  closedAfterHours: 5,
  voters: [users.hang, users.miao, users.azhe, users.xiaolin, users.li, users.zhou, users.laowang],
  ballotFactory: rankingBallot(0.45)
});

makeDecision({
  key: 'overtime',
  spaceId: clubId,
  ownerId: users.hang,
  title: '这周末要不要加班赶展板',
  description: '能来的时间段都选上，选"都不加班"也完全没问题。',
  method: 'approval',
  optionLabels: ['周六上午', '周六下午', '周日上午', '都不加班'],
  settings: { anonymity: 'none' },
  createdAt: hoursAgo(9),
  voters: clubMembers,
  ballotFactory: approvalBallot()
});

makeDecision({
  key: 'scoring',
  spaceId: clubId,
  ownerId: users.chen,
  title: '新生辩论赛赛制方案打分',
  description: '四个方案，0–100 分，可以只给部分方案打分。',
  method: 'score',
  optionLabels: ['方案一：四轮单败', '方案二：小组循环', '方案三：混合赛制', '方案四：擂台制'],
  settings: { anonymity: 'pseudo', visibility: 'link' },
  createdAt: hoursAgo(140),
  status: 'closed',
  closedAfterHours: 8,
  voters: clubMembers,
  ballotFactory: scoreBallot()
});

makeDecision({
  key: 'washer',
  spaceId: dormId,
  ownerId: users.laowang,
  title: '宿舍要不要凑钱买台洗衣机',
  description: '二手 800，一人 160，用两年。',
  method: 'single_choice',
  optionLabels: ['买', '不买', '再看看双十一'],
  settings: { anonymity: 'none', visibility: 'link' },
  createdAt: hoursAgo(168),
  status: 'closed',
  closedAfterHours: 4,
  voters: dormMembers,
  ballotFactory: singleChoiceBallot(0)
});

makeDecision({
  key: 'rental',
  spaceId: null,
  ownerId: users.miao,
  title: '要不要定下这套两居',
  description: '押一付三，离地铁 600 米。需要 2/3 同意。',
  method: 'yes_no',
  optionLabels: [],
  settings: { anonymity: 'pseudo', threshold: 'supermajority', quorumPct: 60 },
  createdAt: hoursAgo(20),
  voters: [{ id: users.miao }, { id: users.hang }, { id: users.laowang }, { id: users.xiaolin }],
  ballotFactory: yesNoBallot(0.7)
});

makeDecision({
  key: 'venue',
  spaceId: clubId,
  ownerId: users.azhe,
  title: '下周活动用哪个教室',
  description: '三个都能借到，选个大家都方便的。',
  method: 'single_choice',
  optionLabels: ['A301（有投影）', 'B102（安静）', '创客空间（要预约）'],
  settings: { anonymity: 'none' },
  createdAt: hoursAgo(5),
  voters: clubMembers,
  ballotFactory: singleChoiceBallot(1)
});

makeDecision({
  key: 'elevator',
  spaceId: communityId,
  ownerId: users.zhang,
  title: '电梯大修：三个报价方案怎么选',
  description: '三家维保公司的方案与报价，请大家排序。结果仅作业主群内共识记录。',
  method: 'ranking',
  optionLabels: ['甲：原厂维保 4.2 万', '乙：第三方 2.8 万', '丙：分期改造 3.6 万'],
  settings: { anonymity: 'none', visibility: 'link' },
  createdAt: hoursAgo(200),
  status: 'closed',
  closedAfterHours: 9,
  voters: communityMembers,
  ballotFactory: rankingBallot(0.5)
});

makeDecision({
  key: 'meetup',
  spaceId: null,
  ownerId: users.hang,
  title: '周六聚会定在哪',
  description: '外地朋友也来，选个人均不太高的。',
  method: 'single_choice',
  optionLabels: ['江边烧烤', '老城区小酒馆', '家里做饭', 'KTV'],
  settings: { anonymity: 'none', guestAllowed: true },
  createdAt: hoursAgo(3),
  voters: [users.hang, users.miao, users.azhe, users.xiaolin, users.laowang],
  ballotFactory: singleChoiceBallot(0)
});

/* --- 分账 --- */
function insertSplit({ kind, title, payload, ownerId, createdAt }) {
  const result = computeSplit(kind, payload);
  const id = randomUUID();
  run(
    'INSERT INTO splits (id, owner_id, space_id, kind, title, payload_json, result_json, created_at, updated_at) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?)',
    id,
    ownerId,
    kind,
    title,
    JSON.stringify(payload),
    JSON.stringify(result),
    createdAt,
    createdAt
  );
  run(
    'INSERT INTO events (at, actor, kind, ref_type, ref_id, data_json) VALUES (?, ?, ?, ?, ?, ?)',
    createdAt,
    ownerId,
    'split.create',
    'split',
    id,
    JSON.stringify({ kind })
  );
  return id;
}

insertSplit({
  kind: 'bill',
  title: '三亚四天三晚 AA',
  ownerId: users.hang,
  createdAt: hoursAgo(60),
  payload: {
    currency: 'CNY',
    members: [
      { id: 'm1', name: '阿航' },
      { id: 'm2', name: '小妙' },
      { id: 'm3', name: '老王' },
      { id: 'm4', name: '阿哲' }
    ],
    expenses: [
      {
        id: 'e1',
        label: '机票（4 人）',
        payer: 'm1',
        amountCents: 348000,
        participants: ['m1', 'm2', 'm3', 'm4']
      },
      {
        id: 'e2',
        label: '民宿两晚',
        payer: 'm2',
        amountCents: 156000,
        participants: ['m1', 'm2', 'm3', 'm4']
      },
      {
        id: 'e3',
        label: '租车 + 油费',
        payer: 'm3',
        amountCents: 68000,
        participants: ['m1', 'm2', 'm3', 'm4']
      },
      { id: 'e4', label: '海鲜大餐', payer: 'm4', amountCents: 52000, participants: ['m1', 'm2', 'm3'] }
    ]
  }
});

insertSplit({
  kind: 'rent',
  title: '两居室房租分摊（主卧带独卫）',
  ownerId: users.miao,
  createdAt: hoursAgo(120),
  payload: {
    members: [
      { id: 'm1', name: '小妙' },
      { id: 'm2', name: '阿航' },
      { id: 'm3', name: '小林' }
    ],
    rooms: [
      { id: 'r1', label: '主卧（带独卫）', valueCents: 220000, occupantId: 'm1' },
      { id: 'r2', label: '次卧（朝南）', valueCents: 160000, occupantId: 'm2' },
      { id: 'r3', label: '次卧（朝北）', valueCents: 120000, occupantId: 'm3' }
    ]
  }
});

insertSplit({
  kind: 'assign',
  title: '三个车位怎么分（按偏好）',
  ownerId: users.zhang,
  createdAt: hoursAgo(30),
  payload: {
    items: [
      { id: 'i1', label: 'B1-08（近电梯）' },
      { id: 'i2', label: 'B1-15（靠墙）' },
      { id: 'i3', label: 'B2-03（最远）' }
    ],
    members: [
      { id: 'm1', name: '老王' },
      { id: 'm2', name: '阿航' },
      { id: 'm3', name: '李工' }
    ],
    preferences: {
      m1: ['i1', 'i2', 'i3'],
      m2: ['i1', 'i3', 'i2'],
      m3: ['i2', 'i1', 'i3']
    }
  }
});

/* --- 排班 --- */
function insertSchedule({ title, payload, ownerId, createdAt }) {
  const result = solveSchedule(payload);
  const id = randomUUID();
  run(
    'INSERT INTO schedules (id, owner_id, space_id, title, payload_json, result_json, created_at, updated_at) VALUES (?, ?, NULL, ?, ?, ?, ?, ?)',
    id,
    ownerId,
    title,
    JSON.stringify(payload),
    JSON.stringify(result),
    createdAt,
    createdAt
  );
  run(
    'INSERT INTO events (at, actor, kind, ref_type, ref_id, data_json) VALUES (?, ?, ?, ?, ?, ?)',
    createdAt,
    ownerId,
    'schedule.create',
    'schedule',
    id,
    null
  );
  return id;
}

/** 本地日历日 → YYYY-MM-DD；不能用 toISOString，否则东八区凌晨会退到前一天。 */
function localDay(d) {
  const pad = (v) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function nextDays(n) {
  const out = [];
  const base = new Date();
  for (let i = 1; i <= n; i += 1) {
    const d = new Date(base.getTime() + i * 86400_000);
    const iso = localDay(d);
    const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
    out.push({
      id: `s${i}`,
      label: `${d.getMonth() + 1}/${d.getDate()} ${week}`,
      date: iso,
      need: 1,
      skills: []
    });
  }
  return out;
}

const dutySlots = nextDays(7);
insertSchedule({
  title: '6-302 宿舍十二月值日',
  ownerId: users.hang,
  createdAt: hoursAgo(18),
  payload: {
    slots: dutySlots,
    members: [
      { id: 'm1', name: '阿航', min: 1, max: 2 },
      { id: 'm2', name: '小妙', min: 1, max: 2 },
      { id: 'm3', name: '老王', min: 1, max: 2 },
      { id: 'm4', name: '阿哲', min: 1, max: 2 },
      { id: 'm5', name: '小林', min: 1, max: 2 }
    ],
    availability: {
      m1: { s1: 'no', s2: 'prefer' },
      m2: { s3: 'no', s6: 'avoid' },
      m3: { s5: 'no' },
      m4: { s2: 'no', s7: 'prefer' },
      m5: { s4: 'no', s1: 'avoid' }
    },
    rules: { maxConsecutiveDays: 2, balanceTolerance: 1 },
    seed: 7
  }
});

const shiftSlots = nextDays(7).map((s, i) => ({ ...s, need: i >= 5 ? 2 : 1 }));
insertSchedule({
  title: '咖啡店下周值班表',
  ownerId: users.miao,
  createdAt: hoursAgo(40),
  payload: {
    slots: shiftSlots,
    members: [
      { id: 'm1', name: '小妙', min: 2, max: 4 },
      { id: 'm2', name: '阿哲', min: 2, max: 4 },
      { id: 'm3', name: '小林', min: 1, max: 3 },
      { id: 'm4', name: '老王', min: 1, max: 3 }
    ],
    availability: {
      m1: { s2: 'no' },
      m2: { s4: 'no', s5: 'no' },
      m3: { s1: 'prefer', s7: 'avoid' },
      m4: { s3: 'no' }
    },
    rules: { maxConsecutiveDays: 3, balanceTolerance: 1 },
    seed: 11
  }
});

/* --- 汇总 --- */
const counts = {
  users: get('SELECT COUNT(*) AS c FROM users').c,
  spaces: get('SELECT COUNT(*) AS c FROM spaces').c,
  decisions: get('SELECT COUNT(*) AS c FROM decisions').c,
  closed: get("SELECT COUNT(*) AS c FROM decisions WHERE status = 'closed'").c,
  participants: get('SELECT COUNT(*) AS c FROM participants').c,
  ballots: get('SELECT COUNT(*) AS c FROM ballots').c,
  splits: get('SELECT COUNT(*) AS c FROM splits').c,
  schedules: get('SELECT COUNT(*) AS c FROM schedules').c
};

console.log('');
console.log('示例数据已就绪');
console.log('  示例账号  demo@dingle.app / dingle2026');
console.log('  备用账号  miao@dingle.app、wang@dingle.app、zhe@dingle.app（同一密码）');
console.log('  邀请码    J302DORM（宿舍）、JDEBATE（辩论社）');
console.log(`  清理旧示例用户: ${removed} 个`);
console.log(
  `  当前库内：${counts.users} 用户 / ${counts.spaces} 空间 / ${counts.decisions} 决策（${counts.closed} 已结束）/ ` +
    `${counts.participants} 参与记录 / ${counts.ballots} 张票 / ${counts.splits} 分账 / ${counts.schedules} 排班`
);
console.log('');

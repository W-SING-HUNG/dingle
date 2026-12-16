/**
 * 引擎回归测试：覆盖边界条件与计分口径。
 *  - schedule：缺省上限/需求、回溯时限、容量预检、非法 availability、缺 date 的连续天数口径；
 *  - rank：未通过判定、预算/批准/排序校验、重复票去重、哈希绑定 settings、weightMode、
 *          Borda 固定标尺、成对偏好口径、explanation 文案；
 *  - fairness：最少笔数子集 DP、兜底分配、偏好重复校验、转账净额守恒。
 * 数学性质：小规模独立 DP 对拍最少转账笔数、随机零和守恒、Schulze 两两矩阵独立复算。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tally, validateBallot } from '../rank.js';
import { computeBill, computeShare, computeAssign, computeRent } from '../fairness.js';
import { solveSchedule } from '../schedule.js';

const bal = (participantId, payload, weight = 1) => ({ participantId, weight, payload });

const YN = [
  { id: 'yes', label: '赞成' },
  { id: 'no', label: '反对' },
  { id: 'abstain', label: '弃权' }
];

// ---------- schedule.js ----------

test('排班：成员不传 max 也能被排入（缺省上限按校验层同一口径回落）', () => {
  const r = solveSchedule({
    slots: [{ id: 's1', label: '做饭', date: '2026-12-16', need: 1, skills: ['cook'] }],
    members: [
      { id: 'm1', name: '甲', skills: ['cook'] },
      { id: 'm2', name: '乙', skills: [] }
    ],
    availability: {},
    rules: {},
    seed: 1
  });
  assert.deepEqual(r.assignments[0].memberIds, ['m1']);
  assert.equal(r.feasible, true);
});

test('排班：不可行紧约束（30×30）容量预检秒级返回，不进入指数回溯', () => {
  const n = 30;
  const slots = Array.from({ length: n }, (_, i) => ({
    id: `s${i + 1}`,
    label: `槽${i + 1}`,
    date: `2027-01-${String(1 + (i % 28)).padStart(2, '0')}`,
    need: 2,
    skills: []
  }));
  const members = Array.from({ length: n }, (_, i) => ({
    id: `m${i + 1}`,
    name: `成员${i + 1}`,
    min: 0,
    max: 1,
    skills: []
  }));
  const t0 = Date.now();
  const r = solveSchedule({ slots, members, availability: {}, rules: { maxConsecutiveDays: 0 }, seed: 1 });
  const ms = Date.now() - t0;
  assert.equal(r.feasible, false);
  assert.ok(r.unmet.length > 0);
  assert.ok(r.solver.precheckReasons.length > 0);
  assert.ok(ms < 1000, `应在秒级返回，实际 ${ms}ms`);
  assert.ok(r.solver.totalCapacity < r.solver.totalNeed);
});

test('排班：非法 availability 取值直接报错，不静默当作可用', () => {
  assert.throws(
    () =>
      solveSchedule({
        slots: [{ id: 's1', date: '2026-12-16', need: 1, skills: [] }],
        members: [{ id: 'm1', name: '甲' }],
        availability: { m1: { s1: 'maybe' } },
        rules: {},
        seed: 1
      }),
    /可用性取值/
  );
});

test('排班：不可用（no）成员绝不被排他，且不超 max（随机压力硬约束）', () => {
  let hardNo = 0;
  let overMax = 0;
  for (let t = 0; t < 60; t += 1) {
    const memberCount = 2 + Math.floor(Math.random() * 4);
    const members = Array.from({ length: memberCount }, (_, i) => ({
      id: `m${i + 1}`,
      name: `成员${i + 1}`,
      min: 0,
      max: 1 + Math.floor(Math.random() * 3),
      skills: []
    }));
    const slots = Array.from({ length: 3 }, (_, i) => ({
      id: `s${i + 1}`,
      label: `槽${i + 1}`,
      date: `2026-12-${16 + i}`,
      need: 1 + Math.floor(Math.random() * 2),
      skills: []
    }));
    const availability = {};
    for (const m of members) {
      availability[m.id] = {};
      for (const s of slots)
        availability[m.id][s.id] = Math.random() < 0.3 ? 'no' : Math.random() < 0.2 ? 'avoid' : 'ok';
    }
    const r = solveSchedule({ slots, members, availability, rules: { maxConsecutiveDays: 0 }, seed: t });
    for (const a of r.assignments)
      for (const mid of a.memberIds) {
        if (availability[mid][a.slotId] === 'no') hardNo += 1;
        const load = r.loads.find((x) => x.memberId === mid).count;
        const max = members.find((x) => x.id === mid).max;
        if (load > max) overMax += 1;
      }
  }
  assert.equal(hardNo, 0);
  assert.equal(overMax, 0);
});

test('排班：缺 date 的槽位按独立日期处理，不触发连续天数硬违规', () => {
  const r = solveSchedule({
    slots: [
      { id: 's1', label: '槽1', need: 1, skills: [] },
      { id: 's2', label: '槽2', need: 1, skills: [] }
    ],
    members: [{ id: 'm1', name: '甲', max: 2 }],
    availability: {},
    rules: { maxConsecutiveDays: 1 },
    seed: 1
  });
  const hard = r.violations.filter((v) => v.type === 'hard');
  assert.equal(hard.length, 0);
});

test('排班：可行小实例回溯仍能找到可行解', () => {
  const r = solveSchedule({
    slots: [
      { id: 's1', label: '周一', date: '2026-12-16', need: 1, skills: [] },
      { id: 's2', label: '周二', date: '2026-12-17', need: 1, skills: [] }
    ],
    members: [
      { id: 'm1', name: '甲', min: 1, max: 3 },
      { id: 'm2', name: '乙', min: 1, max: 3 }
    ],
    availability: {},
    rules: { maxConsecutiveDays: 2 },
    seed: 42
  });
  assert.equal(r.feasible, true);
  assert.equal(
    r.assignments.every((a) => a.filled),
    true
  );
});

// ---------- rank.js：yes_no 口径 ----------

test('表决：全弃权不得判通过，winners 为空、winner 为 null', () => {
  const r = tally({
    method: 'yes_no',
    options: YN,
    settings: { invited: 3, quorumPct: 0 },
    ballots: [
      bal('p1', { choice: 'abstain' }),
      bal('p2', { choice: 'abstain' }),
      bal('p3', { choice: 'abstain' })
    ]
  });
  assert.equal(r.passed, false);
  assert.deepEqual(r.winners, []);
  assert.equal(r.winner, null);
});

test('表决：未通过（反对领先）不得把 no 标为赢家', () => {
  const r = tally({
    method: 'yes_no',
    options: YN,
    ballots: [bal('p1', { choice: 'yes' }), bal('p2', { choice: 'no' }), bal('p3', { choice: 'no' })]
  });
  assert.equal(r.passed, false);
  assert.deepEqual(r.winners, []);
  assert.equal(r.winner, null);
});

test('表决：多数赞成通过时 winners 为 yes、winner 为 yes', () => {
  const r = tally({
    method: 'yes_no',
    options: YN,
    ballots: [bal('p1', { choice: 'yes' }), bal('p2', { choice: 'yes' }), bal('p3', { choice: 'no' })]
  });
  assert.equal(r.passed, true);
  assert.deepEqual(r.winners, ['yes']);
  assert.equal(r.winner, 'yes');
});

test('表决：supermajority 2/3 边界（2:1 通过，1:2 不通过）', () => {
  const pass = tally({
    method: 'yes_no',
    options: YN,
    settings: { threshold: 'supermajority' },
    ballots: [bal('p1', { choice: 'yes' }), bal('p2', { choice: 'yes' }), bal('p3', { choice: 'no' })]
  });
  const fail = tally({
    method: 'yes_no',
    options: YN,
    settings: { threshold: 'supermajority' },
    ballots: [bal('p1', { choice: 'yes' }), bal('p2', { choice: 'no' }), bal('p3', { choice: 'no' })]
  });
  assert.equal(pass.passed, true);
  assert.equal(fail.passed, false);
});

test('表决：unanimous 口径为反对 0 且至少 1 赞成；纯弃权不通过', () => {
  const withAbstain = tally({
    method: 'yes_no',
    options: YN,
    settings: { threshold: 'unanimous' },
    ballots: [bal('p1', { choice: 'yes' }), bal('p2', { choice: 'abstain' })]
  });
  const abstainOnly = tally({
    method: 'yes_no',
    options: YN,
    settings: { threshold: 'unanimous' },
    ballots: [bal('p1', { choice: 'abstain' })]
  });
  const withNo = tally({
    method: 'yes_no',
    options: YN,
    settings: { threshold: 'unanimous' },
    ballots: [bal('p1', { choice: 'yes' }), bal('p2', { choice: 'no' })]
  });
  assert.equal(withAbstain.passed, true);
  assert.equal(abstainOnly.passed, false);
  assert.equal(withNo.passed, false);
});

test('表决：法定人数不足单独表述，不与通过门槛混为一谈', () => {
  const r = tally({
    method: 'yes_no',
    options: YN,
    invited: 5,
    settings: { quorumPct: 50 },
    ballots: [bal('p1', { choice: 'yes' }), bal('p2', { choice: 'no' })]
  });
  assert.equal(r.counts.quorumMet, false);
  assert.equal(r.passed, false);
  assert.ok(r.explanation.some((l) => l.includes('法定人数')));
});

// ---------- rank.js：选票校验 ----------

test('校验：批准投票空数组被拒绝', () => {
  const opts = [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' }
  ];
  assert.equal(validateBallot('approval', opts, { optionIds: [] }).ok, false);
  assert.equal(validateBallot('approval', opts, { optionIds: ['a'] }).ok, true);
});

test('校验：预算票总额 / 单点 / 整数 / 非负 / 未知 key / 总和 0 边界', () => {
  const opts = [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' }
  ];
  const v = (allocations) => validateBallot('budget', opts, { allocations }, { maxPoints: 100 });
  assert.equal(v({ a: 150 }).ok, false); // 单点超上限
  assert.equal(v({ a: 60, b: 60 }).ok, false); // 总额超限
  assert.equal(v({ a: 1.5 }).ok, false); // 非整数
  assert.equal(v({ a: -5 }).ok, false); // 负数
  assert.equal(v({ a: 0 }).ok, false); // 总和 0
  assert.equal(v({ z: 10 }).ok, false); // 未知 key
  assert.equal(v({ a: 50 }).ok, true);
});

test('预算：超限票在计票层被剔除且不计入完整性哈希', () => {
  const opts = [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' }
  ];
  const r = tally({
    method: 'budget',
    options: opts,
    settings: { maxPoints: 100 },
    ballots: [
      bal('p1', { allocations: { a: 60, b: 40 } }),
      bal('p2', { allocations: { a: 30 } }),
      bal('p3', { allocations: { a: 60, b: 60 } })
    ]
  });
  assert.equal(r.counts.voted, 2);
  assert.equal(r.ranking[0].stats.points, 90);
  assert.equal(r.integrity.ballotCount, 2);
});

test('排序：允许部分排名（拖拽子集），未排名选项在成对对比中平手垫底', () => {
  const opts = [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
    { id: 'c', label: 'C' }
  ];
  assert.equal(validateBallot('ranking', opts, { ranked: ['a', 'b'] }).ok, true);
  const r = tally({ method: 'ranking', options: opts, ballots: [bal('p1', { ranked: ['a', 'b'] })] });
  // 已排名优于未排名：a>c、b>c；未排名之间平手：c 对 a 无偏好票。
  assert.equal(r.pairwise[0][2], 1);
  assert.equal(r.pairwise[1][2], 1);
  assert.equal(r.pairwise[2][0], 0);
  assert.equal(r.pairwise[2][1], 0);
});

test('排序：Borda 固定 n 选项标尺，未排名选项平分底部分值', () => {
  const opts = [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
    { id: 'c', label: 'C' }
  ];
  const r = tally({ method: 'ranking', options: opts, ballots: [bal('p1', { ranked: ['a', 'b'] })] });
  const points = Object.fromEntries(r.ranking.map((e) => [e.optionId, e.stats.points]));
  // n=3：a=2，b=1，未排名 c 平分剩余底部（u=1，底部 0 分）。
  assert.equal(points.a, 2);
  assert.equal(points.b, 1);
  assert.equal(points.c, 0);
});

// ---------- rank.js：去重 / 权重 / 哈希 ----------

test('同一 participantId 重复投票只保留最后一张，不重复计权重', () => {
  const opts = [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' }
  ];
  const r = tally({
    method: 'single_choice',
    options: opts,
    ballots: [bal('p1', { optionId: 'a' }), bal('p1', { optionId: 'b' }), bal('p2', { optionId: 'b' })]
  });
  assert.equal(r.counts.voted, 2);
  assert.equal(r.winner, 'b');
});

test('weightMode=equal 强制权重 1；custom 模式保留传入权重', () => {
  const opts = [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' }
  ];
  const equal = tally({
    method: 'single_choice',
    options: opts,
    settings: { weightMode: 'equal' },
    ballots: [bal('p1', { optionId: 'a' }, 5), bal('p2', { optionId: 'b' }, 1)]
  });
  const aEq = equal.ranking.find((e) => e.optionId === 'a').score;
  const bEq = equal.ranking.find((e) => e.optionId === 'b').score;
  assert.equal(aEq, 1);
  assert.equal(bEq, 1);
  const custom = tally({
    method: 'single_choice',
    options: opts,
    settings: { weightMode: 'custom' },
    ballots: [bal('p1', { optionId: 'a' }, 5), bal('p2', { optionId: 'b' }, 1)]
  });
  assert.equal(custom.ranking.find((e) => e.optionId === 'a').score, 5);
});

test('完整性哈希绑定归一化 settings：改门槛 / 法定人数 / 点数 / 权重模式哈希随之变化', () => {
  const opts = [{ id: 'a', label: 'A' }];
  const ballots = [bal('p1', { optionId: 'a' })];
  const base = tally({
    method: 'single_choice',
    options: opts,
    ballots,
    settings: { threshold: 'majority' }
  });
  const other = (patch) =>
    tally({ method: 'single_choice', options: opts, ballots, settings: patch }).integrity.hash;
  assert.notEqual(base.integrity.hash, other({ threshold: 'unanimous' }));
  assert.notEqual(base.integrity.hash, other({ quorumPct: 80 }));
  assert.notEqual(base.integrity.hash, other({ maxPoints: 50 }));
  assert.notEqual(base.integrity.hash, other({ weightMode: 'custom' }));
  // 同输入两次哈希一致
  const again = tally({ method: 'single_choice', options: opts, ballots });
  assert.equal(base.integrity.hash, again.integrity.hash);
  assert.match(base.integrity.hash, /^sha256:/);
});

test('explanation：评分文案不报“占总得分”；零票提示仍在', () => {
  const opts = [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' }
  ];
  const r = tally({
    method: 'score',
    options: opts,
    ballots: [bal('p1', { scores: { a: 80, b: 70 } }), bal('p2', { scores: { a: 90 } })]
  });
  assert.ok(!r.explanation.some((l) => l.includes('占总得分')));
  const empty = tally({ method: 'score', options: opts, ballots: [] });
  assert.ok(empty.explanation[0].includes('还没有人投票'));
});

// ---------- rank.js：Schulze / Condorcet 小样本对拍 ----------

test('Schulze 对拍：独立复算两两矩阵，Condorcet 胜者与引擎一致', () => {
  const opts = [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
    { id: 'c', label: 'C' }
  ];
  const ballots = [
    bal('p1', { ranked: ['a', 'b', 'c'] }),
    bal('p2', { ranked: ['b', 'a', 'c'] }),
    bal('p3', { ranked: ['b', 'c', 'a'] })
  ];
  const r = tally({ method: 'ranking', options: opts, ballots });

  // 独立复算 W[i][j]：已排名优于未排名，未排名平手。
  const idx = { a: 0, b: 1, c: 2 };
  const W = opts.map(() => opts.map(() => 0));
  for (const b of ballots) {
    const order = b.payload.ranked.map((x) => idx[x]);
    const unranked = [0, 1, 2].filter((i) => !order.includes(i));
    for (const x of order) for (const y of unranked) W[x][y] += b.weight;
    for (let i = 0; i < order.length; i += 1)
      for (let j = i + 1; j < order.length; j += 1) W[order[i]][order[j]] += b.weight;
  }
  for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) assert.equal(r.pairwise[i][j], W[i][j]);

  // 独立找 Condorcet 胜者：两两击败所有对手。
  let condorcet = null;
  for (let i = 0; i < 3; i += 1) {
    if (opts.every((_, j) => i === j || W[i][j] > W[j][i])) condorcet = opts[i].id;
  }
  assert.equal(r.condorcet, condorcet);
  assert.equal(r.condorcet, 'b');
});

// ---------- fairness.js：最少笔数 ----------

/** 独立子集 DP：返回最少转账笔数（人数 − 最大零和组数）。 */
function optimalTransferCount(nets) {
  const nz = nets.filter((x) => x !== 0);
  const n = nz.length;
  if (n <= 1) return 0;
  const total = 1 << n;
  const sum = new Array(total).fill(0);
  for (let mask = 1; mask < total; mask += 1) {
    const lb = mask & -mask;
    const i = Math.round(Math.log2(lb));
    sum[mask] = sum[mask ^ lb] + nz[i];
  }
  const dp = new Array(total).fill(-1);
  dp[0] = 0;
  for (let mask = 1; mask < total; mask += 1) {
    const lb = mask & -mask;
    const rest = mask ^ lb;
    for (let sub = rest; ; sub = (sub - 1) & rest) {
      const group = sub | lb;
      if (sum[group] === 0) {
        const prev = mask ^ group;
        if (dp[prev] >= 0) dp[mask] = Math.max(dp[mask], dp[prev] + 1);
      }
      if (sub === 0) break;
    }
  }
  return n - dp[total - 1];
}

test('分账：经典反例贪心 4 笔，子集 DP 最优 3 笔', () => {
  // 净额 −8,−7,+7,+6,+2（合计 0）：最优簇 {−7,+7}、{−8,+6,+2} → 3 笔。
  const members = [
    { id: 'm1', name: '甲' },
    { id: 'm2', name: '乙' },
    { id: 'm3', name: '丙' },
    { id: 'm4', name: '丁' },
    { id: 'm5', name: '戊' }
  ];
  const expenses = [
    { id: 'e1', label: '车', payer: 'm3', amountCents: 7, participants: ['m2'] },
    { id: 'e2', label: '饭', payer: 'm4', amountCents: 6, participants: ['m1'] },
    { id: 'e3', label: '茶', payer: 'm5', amountCents: 2, participants: ['m1'] }
  ];
  const r = computeBill({ members, expenses });
  assert.equal(r.transferCount, 3);
  assert.equal(r.optimalTransfers, true);
  // 转账后残余净额必须全部为 0。
  const residual = Object.fromEntries(r.balances.map((b) => [b.id, b.netCents]));
  for (const t of r.transfers) {
    residual[t.from] += t.amountCents;
    residual[t.to] -= t.amountCents;
  }
  assert.ok(Object.values(residual).every((x) => x === 0));
});

test('分账：随机账单转账笔数不劣于独立 DP 最优，且净额守恒', () => {
  for (let t = 0; t < 120; t += 1) {
    const n = 2 + Math.floor(Math.random() * 5);
    const members = Array.from({ length: n }, (_, i) => ({ id: `m${i + 1}`, name: `p${i}` }));
    const expenses = [];
    const k = 1 + Math.floor(Math.random() * 3);
    for (let e = 0; e < k; e += 1) {
      const payer = members[Math.floor(Math.random() * n)].id;
      const amountCents = 100 + Math.floor(Math.random() * 900);
      const parts = members
        .slice()
        .sort(() => Math.random() - 0.5)
        .slice(0, 1 + Math.floor(Math.random() * n))
        .map((x) => x.id);
      expenses.push({ id: `e${e}`, label: 'x', payer, amountCents, participants: parts });
    }
    const r = computeBill({ members, expenses });
    const nets = r.balances.map((b) => b.netCents);
    assert.equal(r.transferCount, optimalTransferCount(nets));
    const residual = Object.fromEntries(r.balances.map((b) => [b.id, b.netCents]));
    for (const tr of r.transfers) {
      residual[tr.from] += tr.amountCents;
      residual[tr.to] -= tr.amountCents;
    }
    assert.ok(Object.values(residual).every((x) => x === 0));
  }
});

test('分账：零净额成员不产生转账，optimalTransfers 为 true', () => {
  const r = computeBill({
    members: [{ id: 'm1', name: '甲' }],
    expenses: [{ id: 'e1', label: '饭', payer: 'm1', amountCents: 1000, participants: ['m1'] }]
  });
  assert.equal(r.transferCount, 0);
  assert.equal(r.optimalTransfers, true);
});

// ---------- fairness.js：物品分配 ----------

test('物品分配：无偏好成员兜底分到剩余物品；重复偏好列表报错', () => {
  const r = computeAssign({
    items: [
      { id: 'i1', label: '靠窗位' },
      { id: 'i2', label: '靠门位' },
      { id: 'i3', label: '角落位' }
    ],
    members: [
      { id: 'm1', name: '甲' },
      { id: 'm2', name: '乙' },
      { id: 'm3', name: '丙' }
    ],
    preferences: { m1: ['i1'] }
  });
  assert.equal(r.assignments.length, 3);
  assert.deepEqual(r.unassigned, []);
  const byMember = Object.fromEntries(r.assignments.map((a) => [a.memberId, a.itemId]));
  assert.equal(byMember.m1, 'i1');
  assert.ok(byMember.m2);
  assert.ok(byMember.m3);
  assert.ok(r.notes.some((n) => n.includes('兜底')));

  assert.throws(
    () =>
      computeAssign({
        items: [{ id: 'i1', label: 'x' }],
        members: [{ id: 'm1', name: '甲' }],
        preferences: { m1: ['i1', 'i1'] }
      }),
    /重复物品/
  );
});

test('物品分配：偏好落空的成员也能兜底，不留下应分物品', () => {
  const r = computeAssign({
    items: [{ id: 'i1', label: '靠窗位' }],
    members: [
      { id: 'm1', name: '甲' },
      { id: 'm2', name: '乙' }
    ],
    preferences: { m1: ['i1'] }
  });
  assert.equal(r.assignments.length, 1);
  assert.deepEqual(r.unassigned, []);
});

// ---------- fairness.js：最大余数守恒 ----------

test('分摊 / 房租：合计严格等于总额，reconcile 为 0（随机对拍）', () => {
  for (let t = 0; t < 80; t += 1) {
    const totalCents = 1 + Math.floor(Math.random() * 10000);
    const n = 1 + Math.floor(Math.random() * 4);
    const members = Array.from({ length: n }, (_, i) => ({
      id: `m${i + 1}`,
      weight: 1 + Math.floor(Math.random() * 4)
    }));
    const share = computeShare({ totalCents, members });
    const sum = share.shares.reduce((s, x) => s + x.cents, 0);
    assert.equal(sum, totalCents);
    assert.equal(share.reconcileCents, 0);
  }
  const rent = computeRent({
    rooms: [
      { id: 'r1', label: '主卧', valueCents: 200000, occupantId: 'm1' },
      { id: 'r2', label: '次卧', valueCents: 100000, occupantId: 'm2' }
    ],
    members: [
      { id: 'm1', name: '甲' },
      { id: 'm2', name: '乙' }
    ]
  });
  assert.equal(
    rent.shares.reduce((s, x) => s + x.cents, 0),
    300000
  );
});

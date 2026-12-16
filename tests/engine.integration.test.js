// 集成测试：跨模块串联决策 → 哈希 → 分配 → 排班，模拟服务端调用链路。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  tally,
  validateBallot,
  computeSplit,
  solveSchedule,
  contentHash,
  stableStringify
} from '../server/engine/index.js';

const options = [
  { id: 'a', label: '火锅' },
  { id: 'b', label: '烧烤' },
  { id: 'c', label: '奶茶' }
];

test('决策结果可复核：用留存选票重算哈希与结果一致', () => {
  const ballots = [
    { participantId: 'p1', weight: 1, payload: { optionId: 'a' } },
    { participantId: 'p2', weight: 1, payload: { optionId: 'b' } }
  ];
  const r = tally({ method: 'single_choice', options, ballots, now: '2026-12-15T03:04:05.000Z' });
  const snapshot = {
    decisionId: null,
    method: 'single_choice',
    options: options.map((o) => ({ id: o.id, label: o.label })),
    // 完整性哈希绑定归一化后的计票设置，需与引擎 normalizeSettings 输出一致
    settings: {
      threshold: 'majority',
      quorumPct: 0,
      maxPoints: 100,
      weightMode: 'equal',
      anonymity: 'none'
    },
    ballots: ballots
      .map((b) => ({ participantId: b.participantId, weight: b.weight, payload: b.payload }))
      .sort((x, y) => (String(x.participantId) < String(y.participantId) ? -1 : 1))
  };
  assert.equal(contentHash(snapshot), r.integrity.hash);
  assert.equal(r.integrity.ballotCount, 2);
});

test('校验函数在服务端链路中拦截非法选票', () => {
  assert.equal(validateBallot('ranking', options, { ranked: ['a', 'x'] }).ok, false);
  assert.equal(validateBallot('approval', options, { optionIds: ['a', 'a'] }).ok, false);
});

test('四种分配类型均可通过统一入口计算', () => {
  const bill = computeSplit('bill', {
    members: [
      { id: 'm1', name: '甲' },
      { id: 'm2', name: '乙' }
    ],
    expenses: [{ id: 'e1', payer: 'm1', amountCents: 1000, participants: ['m1', 'm2'] }]
  });
  assert.equal(bill.totalCents, 1000);
  const share = computeSplit('share', {
    totalCents: 100,
    members: [
      { id: 'm1', weight: 1 },
      { id: 'm2', weight: 1 }
    ]
  });
  assert.equal(share.reconcileCents, 0);
  const assign = computeSplit('assign', {
    items: [{ id: 'i1', label: '座位' }],
    members: [{ id: 'm1', name: '甲' }],
    preferences: { m1: ['i1'] }
  });
  assert.equal(assign.assignments[0].itemId, 'i1');
  const rent = computeSplit('rent', {
    rooms: [{ id: 'r1', valueCents: 100000, occupantId: 'm1' }],
    members: [{ id: 'm1', name: '甲' }]
  });
  assert.equal(rent.shares[0].cents, 100000);
});

test('排班端到端：输出负载、公平度与可行标记', () => {
  const r = solveSchedule({
    slots: [{ id: 's1', label: '值日', date: '2026-12-16', need: 1, skills: [] }],
    members: [
      { id: 'm1', name: '甲', min: 1, max: 2 },
      { id: 'm2', name: '乙', min: 0, max: 2 }
    ],
    availability: {},
    rules: {},
    seed: 7
  });
  assert.equal(r.assignments[0].filled, true);
  assert.equal(r.loads.length, 2);
  assert.equal(typeof r.fairness.stdev, 'number');
  assert.equal(r.feasible, true);
});

test('确定性序列化：同结构对象哈希不受键顺序影响', () => {
  const a = stableStringify({ x: 1, y: [2, 3] });
  const b = stableStringify({ y: [2, 3], x: 1 });
  assert.equal(a, b);
  assert.equal(contentHash({ x: 1 }), contentHash({ x: 1 }));
});

test('排序投票集成：Condorcet 胜者与两两矩阵可被结果页消费', () => {
  const r = tally({
    method: 'ranking',
    options,
    ballots: [
      { participantId: 'p1', weight: 1, payload: { ranked: ['a', 'b', 'c'] } },
      { participantId: 'p2', weight: 1, payload: { ranked: ['b', 'a', 'c'] } },
      { participantId: 'p3', weight: 1, payload: { ranked: ['b', 'c', 'a'] } }
    ]
  });
  assert.equal(r.condorcet, 'b');
  assert.equal(r.pairwise.length, 3);
  assert.equal(r.pairwise[0][0], 0);
  assert.ok(r.explanation.length >= 3 && r.explanation.length <= 6);
});

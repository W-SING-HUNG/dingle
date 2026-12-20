import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tally, validateBallot } from '../rank.js';

const opts = [
  { id: 'a', label: '火锅' },
  { id: 'b', label: '烧烤' },
  { id: 'c', label: '奶茶' }
];

const ballot = (participantId, payload, weight = 1) => ({ participantId, weight, payload });

test('单选：得票最多者胜出，计数正确', () => {
  const r = tally({
    method: 'single_choice',
    options: opts,
    ballots: [
      ballot('p1', { optionId: 'a' }),
      ballot('p2', { optionId: 'a' }),
      ballot('p3', { optionId: 'b' })
    ]
  });
  assert.equal(r.winner, 'a');
  assert.equal(r.counts.voted, 3);
  assert.equal(r.ranking[0].score, 2);
  assert.equal(r.passed, null);
});

test('单选：并列第一时 winner 为 null，winners 列出并列者', () => {
  const r = tally({
    method: 'single_choice',
    options: opts,
    ballots: [ballot('p1', { optionId: 'a' }), ballot('p2', { optionId: 'b' })]
  });
  assert.equal(r.winner, null);
  assert.deepEqual(r.winners.sort(), ['a', 'b']);
});

test('批准投票：按批准数排序，平分时看被反对次数', () => {
  const r = tally({
    method: 'approval',
    options: opts,
    ballots: [
      ballot('p1', { optionIds: ['a', 'b'] }),
      ballot('p2', { optionIds: ['a'] }),
      ballot('p3', { optionIds: ['b'] })
    ]
  });
  assert.equal(r.ranking[0].optionId, 'a'); // 反对次数：a 被 1 人反对，b 被 1 人反对，平序后原始顺序
  assert.equal(r.ranking[0].stats.approvals, 2);
});

test('排序投票：存在 Condorcet 胜者时正确识别', () => {
  const r = tally({
    method: 'ranking',
    options: opts,
    ballots: [
      ballot('p1', { ranked: ['a', 'b', 'c'] }),
      ballot('p2', { ranked: ['b', 'a', 'c'] }),
      ballot('p3', { ranked: ['b', 'c', 'a'] })
    ]
  });
  assert.equal(r.condorcet, 'b');
  assert.equal(r.consistency.condorcetWinnerExists, true);
  assert.equal(r.consistency.cycleDetected, false);
  assert.equal(r.winner, 'b');
  assert.equal(r.pairwise[1][0], 2); // b 优于 a 的票数
});

test('排序投票：Condorcet 悖论——循环偏好被检测出来', () => {
  const r = tally({
    method: 'ranking',
    options: opts,
    ballots: [
      ballot('p1', { ranked: ['a', 'b', 'c'] }),
      ballot('p2', { ranked: ['b', 'c', 'a'] }),
      ballot('p3', { ranked: ['c', 'a', 'b'] })
    ]
  });
  assert.equal(r.condorcet, null);
  assert.equal(r.consistency.condorcetWinnerExists, false);
  assert.equal(r.consistency.cycleDetected, true);
  assert.equal(r.pairwise[0][1], 2); // a 优于 b：p1、p3
});

test('分票导致 IRV/多数制与 Condorcet 结果不同：Condorcet 胜者为中间派 C', () => {
  // 4: A>C>B；3: B>C>A；3: C>A>B。多数制/IRV 倾向极端派 A，Condorcet 胜者为中间派 C。
  const r = tally({
    method: 'ranking',
    options: opts,
    ballots: [
      ballot('p1', { ranked: ['a', 'c', 'b'] }),
      ballot('p2', { ranked: ['a', 'c', 'b'] }),
      ballot('p3', { ranked: ['a', 'c', 'b'] }),
      ballot('p4', { ranked: ['a', 'c', 'b'] }),
      ballot('p5', { ranked: ['b', 'c', 'a'] }),
      ballot('p6', { ranked: ['b', 'c', 'a'] }),
      ballot('p7', { ranked: ['b', 'c', 'a'] }),
      ballot('p8', { ranked: ['c', 'a', 'b'] }),
      ballot('p9', { ranked: ['c', 'a', 'b'] }),
      ballot('p10', { ranked: ['c', 'a', 'b'] })
    ]
  });
  assert.equal(r.condorcet, 'c');
  assert.equal(r.pairwise[2][0], 6); // C 优于 A：6:4
  assert.equal(r.pairwise[2][1], 7); // C 优于 B：7:3
});

test('评分投票：按平均分排序，附中位数', () => {
  const r = tally({
    method: 'score',
    options: opts,
    ballots: [ballot('p1', { scores: { a: 80, b: 70 } }), ballot('p2', { scores: { a: 90, b: 60 } })]
  });
  assert.equal(r.ranking[0].optionId, 'a');
  assert.equal(r.ranking[0].stats.avgScore, 85);
  assert.equal(r.ranking[0].stats.medianScore, 85);
});

test('预算投票：按累计点数排序；超总额选票视为非法', () => {
  const r = tally({
    method: 'budget',
    options: opts,
    settings: { maxPoints: 100 },
    ballots: [
      ballot('p1', { allocations: { a: 60, b: 40 } }),
      ballot('p2', { allocations: { a: 30 } }),
      ballot('p3', { allocations: { a: 60, b: 60 } }) // 120 超限
    ]
  });
  assert.equal(r.counts.voted, 2);
  assert.equal(r.ranking[0].optionId, 'a');
  assert.equal(r.ranking[0].stats.points, 90);
});

test('表决：相对多数通过；超 2/3 门槛；全体一致', () => {
  const yn = [
    { id: 'yes', label: '赞成' },
    { id: 'no', label: '反对' },
    { id: 'abstain', label: '弃权' }
  ];
  const maj = tally({
    method: 'yes_no',
    options: yn,
    ballots: [
      ballot('p1', { choice: 'yes' }),
      ballot('p2', { choice: 'yes' }),
      ballot('p3', { choice: 'no' })
    ]
  });
  assert.equal(maj.passed, true);
  const superR = tally({
    method: 'yes_no',
    options: yn,
    settings: { threshold: 'supermajority' },
    ballots: [
      ballot('p1', { choice: 'yes' }),
      ballot('p2', { choice: 'yes' }),
      ballot('p3', { choice: 'yes' }),
      ballot('p4', { choice: 'no' })
    ]
  });
  assert.equal(superR.passed, true); // 3/4 = 75% ≥ 2/3
  const una = tally({
    method: 'yes_no',
    options: yn,
    settings: { threshold: 'unanimous' },
    ballots: [ballot('p1', { choice: 'yes' }), ballot('p2', { choice: 'no' })]
  });
  assert.equal(una.passed, false);
});

test('表决：未达法定人数时 passed=false 并说明', () => {
  const yn = [
    { id: 'yes', label: '赞成' },
    { id: 'no', label: '反对' },
    { id: 'abstain', label: '弃权' }
  ];
  const r = tally({
    method: 'yes_no',
    options: yn,
    invited: 5,
    settings: { quorumPct: 50 },
    ballots: [ballot('p1', { choice: 'yes' }), ballot('p2', { choice: 'no' })]
  });
  assert.equal(r.counts.quorumMet, false);
  assert.equal(r.passed, false);
  assert.ok(r.explanation.some((l) => l.includes('法定人数')));
});

test('零票：winners 为空、winner 为 null，说明还没有人投票', () => {
  const r = tally({ method: 'single_choice', options: opts, ballots: [] });
  assert.deepEqual(r.winners, []);
  assert.equal(r.winner, null);
  assert.ok(r.explanation[0].includes('还没有人投票'));
});

test('单张选票也能出结果', () => {
  const r = tally({ method: 'ranking', options: opts, ballots: [ballot('p1', { ranked: ['c', 'a', 'b'] })] });
  assert.equal(r.winner, 'c');
  assert.equal(r.counts.voted, 1);
});

test('校验：重复选项、无效选项、越界评分、负预算均报错', () => {
  assert.equal(validateBallot('single_choice', [{ id: 'a' }, { id: 'a' }], { optionId: 'a' }).ok, false);
  assert.equal(validateBallot('single_choice', opts, { optionId: 'z' }).ok, false);
  assert.equal(validateBallot('score', opts, { scores: { a: 120 } }).ok, false);
  assert.equal(validateBallot('budget', opts, { allocations: { a: -5 } }).ok, false);
  assert.equal(validateBallot('yes_no', opts, { choice: 'maybe' }).ok, false);
});

test('权重为 0 或负数的选票被视为非法', () => {
  const r = tally({
    method: 'single_choice',
    options: opts,
    ballots: [
      ballot('p1', { optionId: 'a' }, 0),
      ballot('p2', { optionId: 'a' }, -1),
      ballot('p3', { optionId: 'b' })
    ]
  });
  assert.equal(r.counts.voted, 1);
  assert.equal(r.winner, 'b');
});

test('integrity 哈希确定性：两次计票哈希一致，选票数正确', () => {
  const b = [ballot('p1', { optionId: 'a' }), ballot('p2', { optionId: 'b' })];
  const r1 = tally({ method: 'single_choice', options: opts, ballots: b, now: '2026-12-15T03:04:05.000Z' });
  const r2 = tally({ method: 'single_choice', options: opts, ballots: b, now: '2026-12-15T03:04:05.000Z' });
  assert.equal(r1.integrity.hash, r2.integrity.hash);
  assert.match(r1.integrity.hash, /^sha256:/);
  assert.equal(r1.integrity.ballotCount, 2);
  assert.equal(r1.integrity.computedAt, '2026-12-15T03:04:05.000Z');
});

test('非法选项列表（空 / 超 12 个）校验报错', () => {
  assert.equal(validateBallot('single_choice', [], { optionId: 'a' }).ok, false);
  const many = Array.from({ length: 13 }, (_, i) => ({ id: `o${i}` }));
  assert.equal(validateBallot('single_choice', many, { optionId: 'o0' }).ok, false);
});

test('预算投票错误文案统一使用「预算投票」口径', () => {
  const empty = validateBallot('budget', opts, { allocations: {} }, { maxPoints: 100 });
  assert.equal(empty.ok, false);
  assert.ok(empty.error.includes('预算投票'));
  const over = validateBallot('budget', opts, { allocations: { a: 60, b: 60 } }, { maxPoints: 100 });
  assert.equal(over.ok, false);
  assert.ok(over.error.includes('预算投票'));
});

test('纯函数：计票与选票校验不修改选项 / 选票入参', () => {
  const ballots = [ballot('p1', { optionId: 'a' }), ballot('p2', { optionId: 'b' })];
  const snapshot = structuredClone({ options: opts, ballots });
  tally({ method: 'single_choice', options: opts, ballots });
  assert.deepEqual({ options: opts, ballots }, snapshot);

  const payload = { allocations: { a: 60 } };
  const payloadSnapshot = structuredClone(payload);
  validateBallot('budget', opts, payload, { maxPoints: 100 });
  assert.deepEqual(payload, payloadSnapshot);
});

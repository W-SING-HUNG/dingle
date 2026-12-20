import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeBill, computeShare, computeAssign, computeRent, computeSplit } from '../fairness.js';

test('AA 分账：净额合计为 0，转账笔数最少', () => {
  const r = computeBill({
    members: [
      { id: 'm1', name: '甲' },
      { id: 'm2', name: '乙' },
      { id: 'm3', name: '丙' }
    ],
    expenses: [{ id: 'e1', label: '饭钱', payer: 'm1', amountCents: 3000, participants: ['m1', 'm2', 'm3'] }]
  });
  const netSum = r.balances.reduce((s, b) => s + b.netCents, 0);
  assert.equal(netSum, 0);
  assert.equal(r.transferCount, 2); // 两个债务人各一笔，最少笔数
  assert.equal(r.totalCents, 3000);
  assert.deepEqual(r.transfers.map((t) => t.from).sort(), ['m2', 'm3']);
  assert.ok(r.transfers.every((t) => t.amountCents === 1000));
});

test('AA 分账：balances.netCents 反映真实净额（不被转账清算抹平）', () => {
  const r = computeBill({
    members: [
      { id: 'm1', name: '甲' },
      { id: 'm2', name: '乙' },
      { id: 'm3', name: '丙' }
    ],
    expenses: [{ id: 'e1', label: '饭钱', payer: 'm1', amountCents: 3000, participants: ['m1', 'm2', 'm3'] }]
  });
  const byId = Object.fromEntries(r.balances.map((b) => [b.id, b]));
  assert.equal(byId.m1.netCents, 2000);
  assert.equal(byId.m2.netCents, -1000);
  assert.equal(byId.m3.netCents, -1000);
  for (const b of r.balances) {
    assert.equal(b.netCents, b.paidCents - b.owesCents);
  }
  assert.notEqual(r.balances.filter((b) => b.netCents !== 0).length, 0);
});

test('AA 分账：多笔支出后净额仍为 0', () => {
  const r = computeBill({
    members: [
      { id: 'm1', name: '甲' },
      { id: 'm2', name: '乙' }
    ],
    expenses: [
      { id: 'e1', label: '打车', payer: 'm1', amountCents: 2000, participants: ['m1', 'm2'] },
      { id: 'e2', label: '奶茶', payer: 'm2', amountCents: 1000, participants: ['m1', 'm2'] }
    ]
  });
  assert.equal(
    r.balances.reduce((s, b) => s + b.netCents, 0),
    0
  );
  assert.equal(r.totalCents, 3000);
});

test('权重分摊：100 元三人等权，最大余数法合计精确等于总额', () => {
  const r = computeShare({
    totalCents: 100000,
    members: [
      { id: 'm1', name: '甲', weight: 1 },
      { id: 'm2', name: '乙', weight: 1 },
      { id: 'm3', name: '丙', weight: 1 }
    ]
  });
  const sum = r.shares.reduce((s, x) => s + x.cents, 0);
  assert.equal(sum, 100000);
  assert.equal(r.reconcileCents, 0);
  assert.deepEqual(
    r.shares.map((x) => x.cents).sort((a, b) => a - b),
    [33333, 33333, 33334]
  );
});

test('权重分摊：2:1:1 分 100 元，比例正确', () => {
  const r = computeShare({
    totalCents: 100,
    members: [
      { id: 'm1', name: '甲', weight: 2 },
      { id: 'm2', name: '乙', weight: 1 },
      { id: 'm3', name: '丙', weight: 1 }
    ]
  });
  assert.deepEqual(
    r.shares.map((x) => x.cents),
    [50, 25, 25]
  );
  assert.equal(r.reconcileCents, 0);
  assert.equal(r.shares[0].pct, 50);
});

test('物品分配：序列独裁，最受限者先选，满足 envy-free', () => {
  const r = computeAssign({
    items: [
      { id: 'i1', label: '靠窗位' },
      { id: 'i2', label: '靠门位' }
    ],
    members: [
      { id: 'm1', name: '甲' },
      { id: 'm2', name: '乙' }
    ],
    preferences: { m1: ['i1'], m2: ['i2'] }
  });
  assert.equal(r.assignments.length, 2);
  assert.equal(r.assignments[0].memberId, 'm1'); // 偏好名单更短，先选
  assert.equal(r.assignments[0].itemId, 'i1');
  assert.equal(r.envyFree, true);
  assert.deepEqual(r.unassigned, []);
});

test('物品分配：后者偏好前者拿到的物品，判定非 envy-free', () => {
  const r = computeAssign({
    items: [
      { id: 'i1', label: '靠窗位' },
      { id: 'i2', label: '靠门位' }
    ],
    members: [
      { id: 'm1', name: '甲' },
      { id: 'm2', name: '乙' }
    ],
    preferences: { m1: ['i1', 'i2'], m2: ['i1'] }
  });
  assert.equal(r.assignments[0].memberId, 'm2'); // m2 名单更短先选走 i1
  assert.equal(r.envyFree, false);
  assert.ok(r.notes.some((n) => n.includes('眼红')));
});

test('物品分配：空手成员无偏好清单，不眼红他人物品，envyFree 为 true', () => {
  const r = computeAssign({
    items: [
      { id: 'i1', label: '靠窗位' },
      { id: 'i2', label: '靠门位' }
    ],
    members: [
      { id: 'm1', name: '甲' },
      { id: 'm2', name: '乙' },
      { id: 'm3', name: '丙' }
    ],
    preferences: { m1: ['i1'], m2: ['i2'] }
  });
  assert.equal(r.assignments.length, 2);
  assert.equal(r.envyFree, true);
  assert.ok(r.notes.some((n) => n.includes('零眼红（envy-free）')));
});

test('物品分配：空手成员偏好他人拿到的物品，判定 envyFree 为 false', () => {
  const r = computeAssign({
    items: [
      { id: 'i1', label: '靠窗位' },
      { id: 'i2', label: '靠门位' }
    ],
    members: [
      { id: 'm1', name: '甲' },
      { id: 'm2', name: '乙' },
      { id: 'm3', name: '丙' }
    ],
    preferences: { m1: ['i1', 'i2'], m2: ['i1', 'i2'], m3: ['i1'] }
  });
  // 名单最短的 m3 先选走 i1；m1 选走 i2，m2 空手且偏好 i1，判眼红
  assert.equal(r.envyFree, false);
  assert.ok(r.notes.some((n) => n.includes('眼红')));
});

test('房租分摊：按房间价值权重精确到人，公平度给出结论', () => {
  const r = computeRent({
    rooms: [
      { id: 'r1', label: '主卧', valueCents: 200000, occupantId: 'm1' },
      { id: 'r2', label: '次卧', valueCents: 100000, occupantId: 'm2' }
    ],
    members: [
      { id: 'm1', name: '甲' },
      { id: 'm2', name: '乙' }
    ]
  });
  assert.deepEqual(
    r.shares.map((x) => x.cents),
    [200000, 100000]
  );
  assert.equal(r.totalCents, 300000);
  assert.ok(r.fairness.maxDiffPct > 15);
  assert.equal(r.fairness.verdict, '需协商');
});

test('非法输入：成员为空、总额非正、权重全 0、未知参与人均报错', () => {
  assert.throws(() => computeShare({ totalCents: 100, members: [] }), /成员列表为空/);
  assert.throws(() => computeShare({ totalCents: 0, members: [{ id: 'm1', weight: 1 }] }), /正整数分/);
  assert.throws(
    () =>
      computeShare({
        totalCents: 100,
        members: [
          { id: 'm1', weight: 0 },
          { id: 'm2', weight: 0 }
        ]
      }),
    /权重全部为 0/
  );
  assert.throws(
    () =>
      computeBill({
        members: [{ id: 'm1', name: '甲' }],
        expenses: [{ id: 'e1', label: '饭', payer: 'm1', amountCents: 1000, participants: ['m9'] }]
      }),
    /不在成员列表/
  );
});

test('computeSplit 统一入口按 kind 路由，未知类型报错', () => {
  const r = computeSplit('share', {
    totalCents: 100,
    members: [
      { id: 'm1', weight: 1 },
      { id: 'm2', weight: 1 }
    ]
  });
  assert.deepEqual(
    r.shares.map((x) => x.cents),
    [50, 50]
  );
  assert.throws(() => computeSplit('magic', {}), /未知分配类型/);
});

test('分摊：权重为 0 的成员分得 0，总额仍精确', () => {
  const r = computeShare({
    totalCents: 10,
    members: [
      { id: 'm1', weight: 1 },
      { id: 'm2', weight: 0 }
    ]
  });
  assert.deepEqual(
    r.shares.map((x) => x.cents),
    [10, 0]
  );
  assert.equal(r.reconcileCents, 0);
});

const billPayload = () => ({
  members: [
    { id: 'm1', name: '甲' },
    { id: 'm2', name: '乙' },
    { id: 'm3', name: '丙' }
  ],
  expenses: [{ id: 'e1', label: '饭钱', payer: 'm1', amountCents: 3000, participants: ['m1', 'm2', 'm3'] }]
});

function residualZero(r) {
  const residual = Object.fromEntries(r.balances.map((b) => [b.id, b.netCents]));
  for (const t of r.transfers) {
    residual[t.from] += t.amountCents;
    residual[t.to] -= t.amountCents;
  }
  return Object.values(residual).every((x) => x === 0);
}

test('分账：小规模默认预算下子集 DP 给出最优解', () => {
  const r = computeBill(billPayload());
  assert.equal(r.optimalTransfers, true);
  assert.equal(r.transferCount, 2);
  assert.ok(residualZero(r));
});

test('分账：DP 预算耗尽时回落贪心，不抛错且净额仍守恒', () => {
  const r = computeBill(billPayload(), { dpBudgetMs: 0 });
  assert.equal(r.optimalTransfers, false);
  assert.ok(r.transferCount >= 1);
  assert.ok(residualZero(r));
});

test('纯函数：分账 / 分摊 / 物品分配均不修改入参', () => {
  const bill = {
    members: [
      { id: 'm1', name: '甲' },
      { id: 'm2', name: '乙' }
    ],
    expenses: [{ id: 'e1', label: '饭', payer: 'm1', amountCents: 1000, participants: ['m1', 'm2'] }]
  };
  const billSnapshot = structuredClone(bill);
  computeBill(bill);
  assert.deepEqual(bill, billSnapshot);

  const share = {
    totalCents: 1000,
    members: [
      { id: 'm1', weight: 1 },
      { id: 'm2', weight: 1 }
    ]
  };
  const shareSnapshot = structuredClone(share);
  computeShare(share);
  assert.deepEqual(share, shareSnapshot);

  const assign = {
    items: [{ id: 'i1', label: '靠窗位' }],
    members: [{ id: 'm1', name: '甲' }],
    preferences: { m1: ['i1'] }
  };
  const assignSnapshot = structuredClone(assign);
  computeAssign(assign);
  assert.deepEqual(assign, assignSnapshot);

  const rent = {
    rooms: [{ id: 'r1', label: '主卧', valueCents: 200000, occupantId: 'm1' }],
    members: [{ id: 'm1', name: '甲' }]
  };
  const rentSnapshot = structuredClone(rent);
  computeRent(rent);
  assert.deepEqual(rent, rentSnapshot);
});

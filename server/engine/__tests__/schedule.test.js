import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solveSchedule } from '../schedule.js';

const basePayload = () => ({
  slots: [
    { id: 's1', label: '12/16 周一', date: '2026-12-16', need: 1, skills: [] },
    { id: 's2', label: '12/17 周二', date: '2026-12-17', need: 1, skills: [] }
  ],
  members: [
    { id: 'm1', name: '甲', min: 1, max: 3 },
    { id: 'm2', name: '乙', min: 1, max: 3 }
  ],
  availability: {},
  rules: { maxConsecutiveDays: 2, balanceTolerance: 1 },
  seed: 42
});

test('明确不可用的成员绝不被排他', () => {
  const p = basePayload();
  p.availability = { m2: { s1: 'no' } };
  const r = solveSchedule(p);
  const s1 = r.assignments.find((a) => a.slotId === 's1');
  assert.deepEqual(s1.memberIds, ['m1']);
  assert.ok(!s1.memberIds.includes('m2'));
});

test('公平度：两人两班负载均衡，stdev 为 0', () => {
  const r = solveSchedule(basePayload());
  assert.equal(r.fairness.minLoad, 1);
  assert.equal(r.fairness.maxLoad, 1);
  assert.equal(r.fairness.stdev, 0);
  assert.equal(r.fairness.score > 0, true);
  assert.equal(r.feasible, true);
});

test('确定性：同一种子两次求解结果完全一致', () => {
  const r1 = solveSchedule(basePayload());
  const r2 = solveSchedule(basePayload());
  assert.deepEqual(JSON.parse(JSON.stringify(r1)), JSON.parse(JSON.stringify(r2)));
});

test('人数不足时记录未满足需求，feasible 为 false', () => {
  const p = basePayload();
  p.slots = [{ id: 's1', label: '周一', date: '2026-12-16', need: 2, skills: [] }];
  p.availability = { m2: { s1: 'no' } };
  const r = solveSchedule(p);
  assert.equal(r.feasible, false);
  assert.equal(r.unmet.length, 1);
  assert.equal(r.unmet[0].missing, 1);
  assert.ok(r.violations.some((v) => v.type === 'unmet'));
});

test('技能要求：不具备技能的成员不被安排', () => {
  const p = basePayload();
  p.slots = [{ id: 's1', label: '做饭', date: '2026-12-16', need: 1, skills: ['cook'] }];
  p.members = [
    { id: 'm1', name: '甲', min: 1, max: 3, skills: ['cook'] },
    { id: 'm2', name: '乙', min: 1, max: 3, skills: [] }
  ];
  const r = solveSchedule(p);
  assert.deepEqual(r.assignments[0].memberIds, ['m1']);
});

test('偏好与避开计数进入负载统计', () => {
  const p = basePayload();
  p.availability = { m1: { s1: 'prefer' }, m2: { s2: 'avoid' } };
  const r = solveSchedule(p);
  const l1 = r.loads.find((l) => l.memberId === 'm1');
  assert.equal(l1.preferredCount, 1);
  const l2 = r.loads.find((l) => l.memberId === 'm2');
  assert.equal(l2.avoidedCount >= 0, true);
});

test('非法输入：空时间段或空成员列表报错', () => {
  assert.throws(() => solveSchedule({ slots: [], members: [{ id: 'm1' }] }), /时间段列表为空/);
  assert.throws(() => solveSchedule({ slots: [{ id: 's1', need: 1 }], members: [] }), /成员列表为空/);
});

test('输出结构：每个槽位含 filled 与成员姓名', () => {
  const r = solveSchedule(basePayload());
  for (const a of r.assignments) {
    assert.equal(typeof a.filled, 'boolean');
    assert.equal(a.memberNames.length, a.memberIds.length);
  }
  assert.equal(r.loads.length, 2);
});

test('槽位不传 need 时按 1 处理：能排班、可行且无未满足需求', () => {
  const p = basePayload();
  p.slots = [
    { id: 's1', label: '周一', date: '2026-12-16', skills: [] },
    { id: 's2', label: '周二', date: '2026-12-17', skills: [] }
  ];
  const r = solveSchedule(p);
  assert.equal(r.feasible, true);
  assert.equal(r.unmet.length, 0);
  assert.equal(
    r.assignments.every((a) => a.filled),
    true
  );
  assert.equal(r.solver.totalNeed, 2);
  for (const a of r.assignments) assert.equal(a.memberIds.length, 1);
});

test('需求人数非法值仍报错：0 / 非整数 / 非数字 / 超过成员数', () => {
  const members = [{ id: 'm1', name: '甲' }];
  const cases = [
    { id: 's1', date: '2026-12-16', need: 0 },
    { id: 's1', date: '2026-12-16', need: 1.5 },
    { id: 's1', date: '2026-12-16', need: 'x' },
    { id: 's1', date: '2026-12-16', need: 2 }
  ];
  for (const slot of cases) {
    assert.throws(
      () => solveSchedule({ slots: [slot], members, availability: {}, rules: {}, seed: 1 }),
      /需求人数/
    );
  }
});

test('纯函数：求解不修改传入的成员 / 时间段对象（含缺省 min/max、need 的情形）', () => {
  const payload = {
    slots: [
      { id: 's1', label: '周一', date: '2026-12-16', skills: [] },
      { id: 's2', label: '周二', date: '2026-12-17', skills: [] }
    ],
    members: [
      { id: 'm1', name: '甲' },
      { id: 'm2', name: '乙' }
    ],
    availability: {},
    rules: { maxConsecutiveDays: 2 },
    seed: 42
  };
  const snapshot = structuredClone(payload);
  solveSchedule(payload);
  assert.deepEqual(payload, snapshot);
});

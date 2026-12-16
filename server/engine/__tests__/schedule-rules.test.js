import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solveSchedule } from '../schedule.js';

/** 连续 N 天、每天 1 个槽位、need 1 */
const days = (n, need = 1) =>
  Array.from({ length: n }, (_, i) => ({
    id: `s${i + 1}`,
    label: `第 ${i + 1} 天`,
    date: `2026-12-${String(16 + i).padStart(2, '0')}`,
    need,
    skills: []
  }));

const people = (n, { min = 0, max = 9 } = {}) =>
  Array.from({ length: n }, (_, i) => ({ id: `m${i + 1}`, name: `成员${i + 1}`, min, max }));

const findMsg = (r, kw) => r.violations.filter((v) => String(v.message).includes(kw));

test('最多连续天数：单人连排 3 天被限制为 2 天', () => {
  const r = solveSchedule({
    slots: days(3),
    members: people(1),
    availability: {},
    rules: { maxConsecutiveDays: 2, balanceTolerance: 5 },
    seed: 7
  });
  const worked = r.assignments.filter((a) => a.memberIds.length > 0).length;
  assert.equal(worked, 2, '连续 3 天里最多只能排 2 天');
  assert.equal(findMsg(r, '连续上班').length, 0, '求解器不应产出违反连续天数上限的班表');
  assert.equal(r.feasible, false, '有槽位填不上，应标记为不可行');
  assert.ok(r.unmet.length > 0);
});

test('最多连续天数：两人交替可覆盖连续 4 天且不违规', () => {
  const r = solveSchedule({
    slots: days(4),
    members: people(2),
    availability: {},
    rules: { maxConsecutiveDays: 2, balanceTolerance: 1 },
    seed: 7
  });
  assert.equal(r.feasible, true);
  assert.equal(
    r.assignments.every((a) => a.filled),
    true
  );
  assert.equal(r.violations.filter((v) => v.type === 'hard').length, 0);
  // 每人 2 班，跨天连续与否都不得超过 2 天
  for (const m of r.assignments.flatMap((a) => a.memberIds)) {
    assert.ok(['m1', 'm2'].includes(m));
  }
});

test('最多连续天数：设为 0 表示不限制', () => {
  const r = solveSchedule({
    slots: days(3),
    members: people(1),
    availability: {},
    rules: { maxConsecutiveDays: 0, balanceTolerance: 5 },
    seed: 7
  });
  assert.equal(r.assignments.filter((a) => a.memberIds.length > 0).length, 3);
  assert.equal(r.feasible, true);
});

test('均衡容差：忙闲差超出容差时给出软提醒', () => {
  const tight = solveSchedule({
    slots: days(3),
    members: people(2),
    availability: {},
    rules: { maxConsecutiveDays: 0, balanceTolerance: 0 },
    seed: 7
  });
  const hits = findMsg(tight, '均衡容差');
  assert.equal(hits.length, 1, '容差 0 时 3 班分给 2 人必有忙闲差，应有一条提醒');
  assert.equal(hits[0].type, 'soft');
  assert.equal(tight.fairness.maxLoad - tight.fairness.minLoad, 1);

  const loose = solveSchedule({
    slots: days(3),
    members: people(2),
    availability: {},
    rules: { maxConsecutiveDays: 0, balanceTolerance: 1 },
    seed: 7
  });
  assert.equal(findMsg(loose, '均衡容差').length, 0, '容差放宽后不应再提醒');
});

test('均衡容差：完全均分时不产生提醒', () => {
  const r = solveSchedule({
    slots: days(2),
    members: people(2),
    availability: {},
    rules: { maxConsecutiveDays: 2, balanceTolerance: 0 },
    seed: 7
  });
  assert.equal(r.fairness.maxLoad, 1);
  assert.equal(r.fairness.minLoad, 1);
  assert.equal(findMsg(r, '均衡容差').length, 0);
});

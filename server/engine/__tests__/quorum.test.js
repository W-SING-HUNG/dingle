/**
 * 法定人数口径回归测试。
 * 背景（真实 bug）：服务层把"受邀人数"放在 settings.invited 里，引擎只读 input.invited，
 * 于是 invited 回落到"已投票数"，参与率恒为 100%，法定人数永远达标——门槛形同虚设，
 * 结果页还会出现"未通过"与"法定人数达标"自相矛盾。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tally } from '../rank.js';

function ballot(id, payload, weight = 1) {
  return { participantId: id, weight, payload };
}

const YES_NO = [
  { id: 'yes', label: '赞成' },
  { id: 'no', label: '反对' },
  { id: 'abstain', label: '弃权' }
];

test('settings.invited 被采信：4 人投票 / 10 人受邀 → 参与率 40%，法定人数不达标', () => {
  const r = tally({
    method: 'yes_no',
    options: YES_NO,
    settings: { invited: 10, quorumPct: 60, threshold: 'majority' },
    ballots: [
      ballot('p1', { choice: 'yes' }),
      ballot('p2', { choice: 'yes' }),
      ballot('p3', { choice: 'yes' }),
      ballot('p4', { choice: 'no' })
    ]
  });
  assert.equal(r.counts.invited, 10, '受邀人数必须取 settings.invited');
  assert.equal(r.counts.participationPct, 40, '参与率按受邀人数据算');
  assert.equal(r.counts.quorumMet, false, '40% < 60%，法定人数未达');
  assert.equal(r.passed, false, '法定人数未达时不得判通过');
});

test('法定人数达标且多数赞成 → passed=true，且 quorumMet 与 passed 口径一致', () => {
  const r = tally({
    method: 'yes_no',
    options: YES_NO,
    settings: { invited: 4, quorumPct: 60, threshold: 'majority' },
    ballots: [
      ballot('p1', { choice: 'yes' }),
      ballot('p2', { choice: 'yes' }),
      ballot('p3', { choice: 'yes' }),
      ballot('p4', { choice: 'no' })
    ]
  });
  assert.equal(r.counts.participationPct, 100);
  assert.equal(r.counts.quorumMet, true);
  assert.equal(r.passed, true);
});

test('弃权不计入表决有效票（eligible），但计入参与率', () => {
  const r = tally({
    method: 'yes_no',
    options: YES_NO,
    settings: { invited: 4, quorumPct: 80, threshold: 'majority' },
    ballots: [
      ballot('p1', { choice: 'yes' }),
      ballot('p2', { choice: 'no' }),
      ballot('p3', { choice: 'abstain' }),
      ballot('p4', { choice: 'abstain' })
    ]
  });
  // 4 人参与 → 参与率 100%；有效票（赞成+反对）= 2 人 → 2/4 = 50% < 80%，法定人数按有效票算不达标
  assert.equal(r.counts.participationPct, 100);
  assert.equal(r.counts.quorumMet, false);
  assert.equal(r.passed, false);
});

test('没有受邀信息时回落到已投票数，不出现 NaN / 除零', () => {
  const r = tally({
    method: 'single_choice',
    options: [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' }
    ],
    ballots: [ballot('p1', { optionId: 'a' })]
  });
  assert.equal(r.counts.invited, 1);
  assert.equal(r.counts.participationPct, 100);
  assert.ok(Number.isFinite(r.counts.participationPct));
});

test('零票零受邀：参与率 0 而不是 NaN，法定人数按未设门槛放行', () => {
  const r = tally({ method: 'yes_no', options: YES_NO, ballots: [] });
  assert.equal(r.counts.participationPct, 0);
  assert.equal(r.counts.quorumMet, true);
  assert.equal(r.passed, false);
});

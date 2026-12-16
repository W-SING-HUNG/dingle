/**
 * 端到端 API 集成测试：起一个独立服务 + 独立数据库，跑真实 HTTP 流程。
 * 运行：node --test tests/api.test.js
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { rmSync } from 'node:fs';
import os from 'node:os';

const PORT = 8899;
const BASE = `http://127.0.0.1:${PORT}`;
const DB_PATH = join(os.tmpdir(), `dingle-api-${Date.now()}.db`);
let child;

function waitHealthy(tries = 60) {
  return new Promise((resolvePromise, reject) => {
    let n = 0;
    const tick = async () => {
      n += 1;
      try {
        const res = await fetch(`${BASE}/api/health`);
        if (res.ok) return resolvePromise(true);
      } catch {
        /* 还没起来 */
      }
      if (n > tries) return reject(new Error('服务启动超时'));
      setTimeout(tick, 150);
    };
    tick();
  });
}

class Client {
  constructor() {
    this.cookies = new Map();
  }
  store(res) {
    const list = res.headers.getSetCookie?.() || [];
    for (const raw of list) {
      const [pair] = raw.split(';');
      const idx = pair.indexOf('=');
      const k = pair.slice(0, idx).trim();
      const v = pair.slice(idx + 1).trim();
      if (v === '') this.cookies.delete(k);
      else this.cookies.set(k, v);
    }
  }
  async req(method, path, body) {
    const headers = {};
    if (this.cookies.size) {
      headers.Cookie = [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    }
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    this.store(res);
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: res.status, body: json, text, headers: res.headers };
  }
  get(p) {
    return this.req('GET', p);
  }
  post(p, b) {
    return this.req('POST', p, b ?? {});
  }
  put(p, b) {
    return this.req('PUT', p, b ?? {});
  }
  patch(p, b) {
    return this.req('PATCH', p, b ?? {});
  }
  del(p) {
    return this.req('DELETE', p);
  }
}

const stamp = Date.now();
const owner = new Client();
const other = new Client();
const guestA = new Client();
const guestB = new Client();

let spaceId;
let decisionId;
let optionIds = [];
let scheduleId;

before(async () => {
  child = spawn(process.execPath, ['server/index.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(PORT), DINGLE_DB: DB_PATH, NODE_NO_WARNINGS: '1' },
    stdio: ['ignore', 'ignore', process.env.DINGLE_TEST_VERBOSE ? 'inherit' : 'ignore']
  });
  await waitHealthy();
});

after(async () => {
  child?.kill();
  await new Promise((r) => setTimeout(r, 300));
  try {
    rmSync(DB_PATH, { force: true });
    rmSync(`${DB_PATH}-wal`, { force: true });
    rmSync(`${DB_PATH}-shm`, { force: true });
  } catch {
    /* 忽略 */
  }
});

test('健康检查可用', async () => {
  const res = await owner.get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.db, 'ok');
});

test('注册校验：密码太短被拒绝', async () => {
  const res = await owner.post('/api/auth/register', {
    email: `a${stamp}@test.dev`,
    password: '123',
    name: '阿航'
  });
  assert.equal(res.status, 400);
});

test('注册成功并返回用户（不含密码）', async () => {
  const res = await owner.post('/api/auth/register', {
    email: `a${stamp}@test.dev`,
    password: 'dingle2026',
    name: '阿航'
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.name, '阿航');
  assert.equal(res.body.user.pass_hash, undefined);
  assert.equal(res.body.user.password, undefined);
});

test('重复邮箱注册返回 409', async () => {
  const res = await new Client().post('/api/auth/register', {
    email: `a${stamp}@test.dev`,
    password: 'dingle2026',
    name: '阿航二号'
  });
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'CONFLICT');
});

test('未登录访问概览返回 401', async () => {
  const res = await other.get('/api/me/overview');
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, 'UNAUTHORIZED');
});

test('注册第二个账号', async () => {
  const res = await other.post('/api/auth/register', {
    email: `b${stamp}@test.dev`,
    password: 'dingle2026',
    name: '小妙'
  });
  assert.equal(res.status, 201);
});

test('创建空间', async () => {
  const res = await owner.post('/api/spaces', { name: '6-302 宿舍', purpose: 'dorm' });
  assert.equal(res.status, 201);
  spaceId = res.body.space.id;
  assert.ok(spaceId);
  assert.equal(res.body.space.memberCount, 1);
  assert.equal(res.body.space.role, 'owner');
});

test('邀请码可以加入空间', async () => {
  const inv = await owner.post(`/api/spaces/${spaceId}/invites`, { maxUses: 5, ttlHours: 24 });
  assert.equal(inv.status, 201);
  assert.ok(inv.body.code);
  const joined = await other.post('/api/spaces/join', { code: inv.body.code });
  assert.equal(joined.status, 200);
  assert.equal(joined.body.space.memberCount, 2);
});

test('创建决策：排序投票', async () => {
  const res = await owner.post('/api/decisions', {
    title: '周五晚上吃什么',
    description: '就这一顿，别纠结',
    method: 'ranking',
    options: [{ label: '火锅' }, { label: '烧烤' }, { label: '日料' }, { label: '川菜' }],
    spaceId,
    settings: { anonymity: 'none', liveResult: true, deadline: null }
  });
  assert.equal(res.status, 201);
  decisionId = res.body.decision.id;
  optionIds = res.body.decision.options.map((o) => o.id);
  assert.equal(res.body.decision.options.length, 4);
  assert.equal(res.body.decision.participantCount, 1);
  assert.equal(res.body.decision.settings.visibility, 'link');
});

test('选项校验：少于两个选项被拒绝', async () => {
  const res = await owner.post('/api/decisions', {
    title: '测试',
    method: 'single_choice',
    options: [{ label: '只有一个' }]
  });
  assert.equal(res.status, 400);
});

test('游客加入并投票', async () => {
  const join = await guestA.post(`/api/decisions/${decisionId}/join`, { name: '宿舍甲' });
  assert.equal(join.status, 200, JSON.stringify(join.body));
  const ballot = await guestA.put(`/api/decisions/${decisionId}/ballot`, {
    payload: { ranked: optionIds }
  });
  assert.equal(ballot.status, 200, JSON.stringify(ballot.body));
  assert.equal(ballot.body.votedCount, 1);
});

test('非法选票被拒绝（排序里出现不存在的选项）', async () => {
  const res = await guestB.post(`/api/decisions/${decisionId}/join`, { name: '宿舍乙' });
  assert.equal(res.status, 200);
  const bad = await guestB.put(`/api/decisions/${decisionId}/ballot`, {
    payload: { ranked: ['不存在的选项', optionIds[0]] }
  });
  assert.equal(bad.status, 400);
});

test('票数增加后结果实时更新', async () => {
  const join = await guestB.post(`/api/decisions/${decisionId}/join`, { name: '宿舍乙' });
  assert.equal(join.status, 200);
  const ballot = await guestB.put(`/api/decisions/${decisionId}/ballot`, {
    payload: { ranked: [optionIds[0], optionIds[2], optionIds[1], optionIds[3]] }
  });
  assert.equal(ballot.status, 200, JSON.stringify(ballot.body));
  assert.equal(ballot.body.votedCount, 2);

  const detail = await guestA.get(`/api/decisions/${decisionId}`);
  assert.equal(detail.status, 200);
  const result = detail.body.decision.result;
  assert.ok(result, '应该有实时结果');
  assert.equal(result.counts.voted, 2);
  assert.equal(result.ranking.length, 4);
  assert.ok(Array.isArray(result.pairwise));
  assert.ok(result.integrity.hash.startsWith('sha256:'));
});

test('匿名与隐私：结果不含他人投票明细', async () => {
  const detail = await guestB.get(`/api/decisions/${decisionId}`);
  const raw = JSON.stringify(detail.body);
  assert.equal(raw.includes('guest_key'), false);
  assert.equal(raw.includes('payload":["烧烤"'), false);
});

test('非管理者不能关闭决策', async () => {
  const res = await other.post(`/api/decisions/${decisionId}/close`);
  assert.equal(res.status, 403);
});

test('管理者关闭决策并保存结果', async () => {
  const res = await owner.post(`/api/decisions/${decisionId}/close`);
  assert.equal(res.status, 200);
  assert.equal(res.body.decision.status, 'closed');
  assert.ok(res.body.result.winner);
  assert.ok(res.body.result.explanation.length >= 2);
});

test('结束后不能再投票', async () => {
  const res = await guestA.put(`/api/decisions/${decisionId}/ballot`, {
    payload: { ranked: [optionIds[2]] }
  });
  assert.equal(res.status, 422);
});

test('凭据可被独立复核（哈希一致）', async () => {
  const ev = await owner.get(`/api/decisions/${decisionId}/evidence`);
  assert.equal(ev.status, 200);
  const evidence = ev.body.evidence;
  assert.ok(evidence.hash);
  assert.equal(evidence.ballots.length, 2);
  // 参与者 id 已伪名化
  assert.ok(evidence.ballots.every((b) => b.participantId.startsWith('p_')));

  const verify = await new Client().post(`/api/decisions/${decisionId}/verify`, { evidence });
  assert.equal(verify.status, 200, JSON.stringify(verify.body));
  assert.equal(verify.body.valid, true);
  assert.equal(verify.body.winnerMatches, true);
});

test('篡改凭据后复核失败', async () => {
  const ev = await owner.get(`/api/decisions/${decisionId}/evidence`);
  const tampered = JSON.parse(JSON.stringify(ev.body.evidence));
  tampered.ballots[0].payload = { ranked: [optionIds[3], optionIds[0], optionIds[1], optionIds[2]] };
  const verify = await new Client().post(`/api/decisions/${decisionId}/verify`, { evidence: tampered });
  assert.equal(verify.status, 200);
  assert.equal(verify.body.valid, false);
});

test('AA 分账：净额归零、转账笔数最少', async () => {
  const res = await owner.post('/api/splits', {
    kind: 'bill',
    title: '三亚 3 人 AA',
    payload: {
      currency: 'CNY',
      members: [
        { id: 'm1', name: '阿航' },
        { id: 'm2', name: '小妙' },
        { id: 'm3', name: '老王' }
      ],
      expenses: [
        { id: 'e1', label: '机票', payer: 'm1', amountCents: 300000, participants: ['m1', 'm2', 'm3'] },
        { id: 'e2', label: '房费', payer: 'm2', amountCents: 120000, participants: ['m1', 'm2', 'm3'] }
      ]
    }
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const result = res.body.split.result;
  assert.equal(result.totalCents, 420000);
  const netSum = result.balances.reduce((a, b) => a + b.netCents, 0);
  assert.equal(netSum, 0, '净额之和必须为 0');
  assert.ok(result.transfers.length <= 2, '3 人最多 2 笔转账');
  for (const t of result.transfers) assert.ok(t.amountCents > 0);
});

test('权重分摊：合计精确等于总额', async () => {
  const res = await owner.post('/api/splits', {
    kind: 'share',
    title: '房租分摊',
    payload: {
      totalCents: 100000,
      members: [
        { id: 'm1', name: 'A', weight: 1 },
        { id: 'm2', name: 'B', weight: 1 },
        { id: 'm3', name: 'C', weight: 1 }
      ]
    }
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const sum = res.body.split.result.shares.reduce((a, s) => a + s.cents, 0);
  assert.equal(sum, 100000);
});

test('排班：不可用的人不会被排上', async () => {
  const res = await owner.post('/api/schedules', {
    title: '宿舍值日',
    payload: {
      slots: [
        { id: 's1', label: '12/16 周一', date: '2026-12-16', need: 1 },
        { id: 's2', label: '12/17 周二', date: '2026-12-17', need: 1 }
      ],
      members: [
        { id: 'm1', name: '阿航', min: 0, max: 2 },
        { id: 'm2', name: '小妙', min: 0, max: 2 }
      ],
      availability: { m1: { s1: 'no' }, m2: {} },
      rules: { maxConsecutiveDays: 2 }
    }
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  scheduleId = res.body.schedule.id;
  const result = res.body.schedule.result;
  const s1 = result.assignments.find((a) => a.slotId === 's1');
  assert.ok(s1);
  assert.equal(s1.memberIds.includes('m1'), false, 'm1 明确不可用，不能被排上');
});

test('排班 ICS 导出可用', async () => {
  const res = await owner.get(`/api/schedules/${scheduleId}/ics`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /text\/calendar/);
  assert.ok(res.text.includes('BEGIN:VCALENDAR'));
  assert.ok(res.text.includes('BEGIN:VEVENT'));
  assert.ok(res.text.includes('END:VCALENDAR'));
});

test('公开洞察返回聚合值', async () => {
  const res = await new Client().get('/api/insights/overview');
  assert.equal(res.status, 200);
  assert.ok(res.body.decisionsTotal >= 1);
  assert.ok(Array.isArray(res.body.methodMix));
  assert.equal(res.body.dailySeries.length, 14);
});

test('模板库可直接使用', async () => {
  const res = await new Client().get('/api/templates');
  assert.equal(res.status, 200);
  assert.ok(res.body.items.length >= 8);
  assert.ok(res.body.items.every((t) => t.id && t.title));
});

test('跨站写请求被拒绝（CSRF 防护）', async () => {
  const res = await fetch(`${BASE}/api/decisions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    body: JSON.stringify({
      title: '攻击',
      method: 'single_choice',
      options: [{ label: 'A' }, { label: 'B' }]
    })
  });
  assert.equal(res.status, 403);
});

test('不存在的接口返回 404 JSON', async () => {
  const res = await new Client().get('/api/not-exist');
  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, 'NOT_FOUND');
});

test('空间详情包含成员与统计', async () => {
  const res = await owner.get(`/api/spaces/${spaceId}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.space.members.length, 2);
  assert.ok(typeof res.body.space.stats.medianResolveHours === 'number');
  assert.ok(Array.isArray(res.body.decisions));
});

test('删除决策后无法再访问', async () => {
  const made = await owner.post('/api/decisions', {
    title: '临时决策',
    method: 'single_choice',
    options: [{ label: 'A' }, { label: 'B' }]
  });
  const id = made.body.decision.id;
  const del = await owner.del(`/api/decisions/${id}`);
  assert.equal(del.status, 200);
  const after = await owner.get(`/api/decisions/${id}`);
  assert.equal(after.status, 404);
});

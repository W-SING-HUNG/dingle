/**
 * 核心回归测试：越权防护（IDOR）、一致性、输入上限、索引、SSE 与可观测性。
 * 独立服务 + 独立数据库（系统临时目录），真实 HTTP 流程。
 * 运行：node --test tests/regression.test.js
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { rmSync } from 'node:fs';
import os from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { normalizeSettings } from '../server/service/decision.js';

const PORT = 8918;
const BASE = `http://127.0.0.1:${PORT}`;
const DB_PATH = join(os.tmpdir(), `dingle-regression-${Date.now()}.db`);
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
    if (this.cookies.size)
      headers.Cookie = [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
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
const anon = new Client();

let spaceId;
let spaceDecisionId;
let linkDecisionId;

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
  for (const ext of ['', '-wal', '-shm']) {
    try {
      rmSync(`${DB_PATH}${ext}`, { force: true });
    } catch {
      /* 忽略 */
    }
  }
});

async function register(client, email, name) {
  return client.post('/api/auth/register', { email, password: 'dingle2026', name });
}

test('前置：两个账号注册成功', async () => {
  const a = await register(owner, `reg-a${stamp}@test.dev`, '所有者');
  const b = await register(other, `reg-b${stamp}@test.dev`, '外人');
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  const space = await owner.post('/api/spaces', { name: '核心回归宿舍', purpose: 'dorm' });
  assert.equal(space.status, 201);
  spaceId = space.body.space.id;
});

test('空间可见决策：owner 关闭后，非成员/游客经 /close 不能读到内容（403）', async () => {
  const made = await owner.post('/api/decisions', {
    title: '闭门回归决策',
    method: 'single_choice',
    spaceId,
    options: [{ label: '赞成' }, { label: '反对' }],
    settings: { liveResult: false, visibility: 'space' }
  });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  spaceDecisionId = made.body.decision.id;
  await owner.post(`/api/decisions/${spaceDecisionId}/join`);
  await owner.put(`/api/decisions/${spaceDecisionId}/ballot`, { payload: { optionId: 'o1' } });

  const closeOwner = await owner.post(`/api/decisions/${spaceDecisionId}/close`);
  assert.equal(closeOwner.status, 200);
  assert.equal(closeOwner.body.decision.status, 'closed');

  // 已关闭决策的早返回分支同样过可见性校验，非成员拿不到标题与结果。
  const closeOther = await other.post(`/api/decisions/${spaceDecisionId}/close`);
  const closeAnon = await anon.post(`/api/decisions/${spaceDecisionId}/close`);
  assert.equal(closeOther.status, 403);
  assert.equal(closeAnon.status, 403);
  assert.equal(closeOther.body?.decision?.title, undefined);
});

test('取消后的决策：凭据与结果接口均拒绝（422），不导出选票明细', async () => {
  const made = await owner.post('/api/decisions', {
    title: '将被取消',
    method: 'single_choice',
    options: [{ label: 'A' }, { label: 'B' }],
    settings: { liveResult: false }
  });
  const id = made.body.decision.id;
  await owner.patch(`/api/decisions/${id}`, { status: 'canceled' });

  const evidence = await anon.get(`/api/decisions/${id}/evidence`);
  const result = await anon.get(`/api/decisions/${id}/result`);
  assert.equal(evidence.status, 422);
  assert.equal(result.status, 422);
});

test('spaceId 注入：非成员不能把分账/排班挂到他人空间（403）', async () => {
  const split = await other.post('/api/splits', {
    kind: 'bill',
    title: '注入分账',
    spaceId,
    payload: {
      members: [{ id: 'm1', name: '乙' }],
      expenses: [{ id: 'e1', payer: 'm1', amountCents: 100, participants: ['m1'] }]
    }
  });
  assert.equal(split.status, 403);

  const schedule = await other.post('/api/schedules', {
    title: '注入排班',
    spaceId,
    payload: {
      slots: [{ id: 's1', date: '2026-12-16', need: 1 }],
      members: [{ id: 'm1', name: '乙', min: 0, max: 2 }]
    }
  });
  assert.equal(schedule.status, 403);
});

test('重复投票是覆盖而非追加：votedCount 恒为 1，revision 递增', async () => {
  const made = await owner.post('/api/decisions', {
    title: '改票回归',
    method: 'single_choice',
    options: [{ label: 'A' }, { label: 'B' }]
  });
  const id = made.body.decision.id;
  await owner.post(`/api/decisions/${id}/join`);
  const first = await owner.put(`/api/decisions/${id}/ballot`, { payload: { optionId: 'o1' } });
  assert.equal(first.status, 200);
  assert.equal(first.body.votedCount, 1);
  assert.equal(first.body.ballot.revision, 1);
  const second = await owner.put(`/api/decisions/${id}/ballot`, { payload: { optionId: 'o2' } });
  assert.equal(second.status, 200);
  assert.equal(second.body.votedCount, 1, '改票不得产生第二张选票');
  assert.equal(second.body.ballot.revision, 2);
  assert.equal(second.body.ballot.payload.optionId, 'o2');
});

test('写操作存在性屏蔽：已登录非成员 404，游客 401，不泄露资源是否存在', async () => {
  const made = await owner.post('/api/decisions', {
    title: '屏蔽回归',
    method: 'single_choice',
    options: [{ label: 'A' }, { label: 'B' }]
  });
  const id = made.body.decision.id;
  const patchOther = await other.patch(`/api/decisions/${id}`, { title: '篡改' });
  const patchAnon = await anon.patch(`/api/decisions/${id}`);
  const deleteOther = await other.del(`/api/decisions/${id}`);
  assert.equal(patchOther.status, 404);
  assert.equal(patchAnon.status, 401);
  assert.equal(deleteOther.status, 404);
});

test('排班输入上限：成员/时间段超 50、min 非法均被 400 拒绝且信息具体', async () => {
  const manyMembers = Array.from({ length: 51 }, (_, i) => ({ id: `m${i}`, name: `人${i}`, min: 0, max: 2 }));
  const overMembers = await owner.post('/api/schedules', {
    title: '超员',
    payload: { slots: [{ id: 's1', date: '2026-12-16', need: 1 }], members: manyMembers }
  });
  assert.equal(overMembers.status, 400);
  assert.match(overMembers.body.error.message, /成员最多 50 人/);

  const badMin = await owner.post('/api/schedules', {
    title: '坏 min',
    payload: {
      slots: [{ id: 's1', date: '2026-12-16', need: 1 }],
      members: [{ id: 'm1', name: '甲', min: 'x', max: 2 }]
    }
  });
  assert.equal(badMin.status, 400);
  assert.match(badMin.body.error.message, /值班次数下限/);
});

test('响应带 X-Request-Id，健康检查反映 db 与 uptime', async () => {
  const health = await owner.get('/api/health');
  assert.equal(health.status, 200);
  assert.ok(health.headers.get('x-request-id'));
  assert.equal(health.body.db, 'ok');
  assert.equal(typeof health.body.uptime, 'number');
});

test('SSE 订阅：返回 event-stream，首帧带 retry 重连提示', async () => {
  const made = await owner.post('/api/decisions', {
    title: 'SSE 回归',
    method: 'single_choice',
    options: [{ label: 'A' }, { label: 'B' }]
  });
  linkDecisionId = made.body.decision.id;
  const res = await fetch(`${BASE}/api/decisions/${linkDecisionId}/stream`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /text\/event-stream/);
  const reader = res.body.getReader();
  const { value } = await reader.read();
  const frame = new TextDecoder().decode(value || Buffer.alloc(0));
  assert.match(frame, /retry: \d+/);
  await reader.cancel();
});

test('索引存在：按 owner / participant / actor 的高频查询走索引', () => {
  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  const indexes = db
    .prepare("SELECT name FROM sqlite_master WHERE type='index'")
    .all()
    .map((r) => r.name);
  for (const name of [
    'idx_splits_owner',
    'idx_schedules_owner',
    'idx_ballots_participant',
    'idx_participants_user',
    'idx_events_actor'
  ]) {
    assert.ok(indexes.includes(name), `缺少索引 ${name}`);
  }
  db.close();
});

test('列表可见性：非成员看不到空间可见决策，只能看到链接决策', async () => {
  const mine = await other.get('/api/me/decisions');
  assert.equal(mine.status, 200);
  const ids = mine.body.items.map((d) => d.id);
  assert.ok(!ids.includes(spaceDecisionId), '空间可见决策不应出现在非成员列表');
});

test('匿名归一化：pseudo 是 partial 别名，不回退 none、不新增第四档', () => {
  assert.equal(normalizeSettings({ anonymity: 'pseudo' }, 'single_choice').anonymity, 'partial');
  assert.equal(normalizeSettings({ anonymity: 'partial' }, 'single_choice').anonymity, 'partial');
  assert.equal(normalizeSettings({ anonymity: 'full' }, 'single_choice').anonymity, 'full');
  assert.equal(normalizeSettings({ anonymity: 'none' }, 'single_choice').anonymity, 'none');
  assert.equal(normalizeSettings({ anonymity: 'bogus' }, 'single_choice').anonymity, 'none');
});

test('pseudo 决策：owner / 非成员 / 游客都拿不到参与者姓名，participants 为 null', async () => {
  const made = await owner.post('/api/decisions', {
    title: '匿名别名回归',
    method: 'single_choice',
    options: [{ label: 'A' }, { label: 'B' }],
    settings: { anonymity: 'pseudo' }
  });
  assert.equal(made.status, 201);
  const id = made.body.decision.id;
  assert.equal(made.body.decision.settings.anonymity, 'partial');
  await owner.post(`/api/decisions/${id}/join`, { name: '创建者本人' });

  const ownerView = await owner.get(`/api/decisions/${id}`);
  assert.equal(ownerView.body.decision.settings.anonymity, 'partial');
  assert.equal(ownerView.body.decision.participants, null);
  assert.ok(ownerView.body.decision.myParticipant, '本人仍能看到自己的参与记录');

  const otherView = await other.get(`/api/decisions/${id}`);
  assert.equal(otherView.status, 200);
  assert.equal(otherView.body.decision.settings.anonymity, 'partial');
  assert.equal(otherView.body.decision.participants, null);

  const guestView = await anon.get(`/api/decisions/${id}`);
  assert.equal(guestView.status, 200);
  assert.equal(guestView.body.decision.settings.anonymity, 'partial');
  assert.equal(guestView.body.decision.participants, null);
});

test('对照：none 级别决策对游客回传参与者姓名（公开名单开关未被误改）', async () => {
  const made = await owner.post('/api/decisions', {
    title: '公开名单对照',
    method: 'single_choice',
    options: [{ label: 'A' }, { label: 'B' }],
    settings: { anonymity: 'none' }
  });
  const id = made.body.decision.id;
  await owner.post(`/api/decisions/${id}/join`, { name: '公开成员' });
  const guestView = await anon.get(`/api/decisions/${id}`);
  assert.equal(guestView.body.decision.settings.anonymity, 'none');
  assert.ok(Array.isArray(guestView.body.decision.participants));
  assert.ok(guestView.body.decision.participants.length >= 1);
  for (const p of guestView.body.decision.participants) {
    assert.ok(typeof p.name === 'string' && p.name.length > 0, 'none 级别应回传参与者姓名');
  }
});

test('重复加入空间幂等：joined 标记变化，动态流不重复记「加入了空间」', async () => {
  const space = await owner.post('/api/spaces', { name: '幂等回归空间' });
  assert.equal(space.status, 201);
  const spaceId = space.body.space.id;
  const inv = await owner.post(`/api/spaces/${spaceId}/invites`, { maxUses: 5, ttlHours: 24 });
  assert.equal(inv.status, 201);

  const first = await other.post('/api/spaces/join', { code: inv.body.code });
  assert.equal(first.status, 200);
  assert.equal(first.body.joined, true, '首次加入应为 joined=true');
  assert.equal(first.body.space.memberCount, 2);

  const second = await other.post('/api/spaces/join', { code: inv.body.code });
  assert.equal(second.status, 200);
  assert.equal(second.body.joined, false, '已是成员时应为 joined=false，前端据此提示无需重复加入');
  assert.equal(second.body.space.memberCount, 2, '重复加入不应增加成员');

  const overview = await other.get('/api/me/overview');
  assert.equal(overview.status, 200);
  const joins = overview.body.activity.filter((e) => e.kind === 'space.join' && e.refId === spaceId);
  assert.equal(joins.length, 1, '重复加入不应写入第二条 space.join 事件');
});

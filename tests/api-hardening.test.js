/**
 * 后端健壮性回归：状态机 / 账号清理 / 隐私 / 角色接口 / 会话哈希 / SSE 限流。
 * 独立服务 + 临时数据库（系统临时目录），端口 8921，不触碰 data/dingle.db 与 8787。
 * 运行：node --test tests/api-hardening.test.js
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { rmSync } from 'node:fs';
import os from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { subscribe } from '../server/sse.js';

const PORT = 8921;
const BASE = `http://127.0.0.1:${PORT}`;
const DB_PATH = join(os.tmpdir(), `dingle-hardening-${Date.now()}.db`);
let child;
let db;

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
  cookie(name) {
    return this.cookies.get(name);
  }
}

const stamp = Date.now();
const owner = new Client();
const member = new Client();
const outsider = new Client();
const disposable = new Client();
const other = new Client();

let ownerSpaceId;
let votedDecisionId;
let deadlineDecisionId;
let hiddenVotedCountId;

async function register(client, email, name) {
  return client.post('/api/auth/register', { email, password: 'dingle2026', name });
}

before(async () => {
  child = spawn(process.execPath, ['server/index.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(PORT), DINGLE_DB: DB_PATH, NODE_NO_WARNINGS: '1' },
    stdio: ['ignore', 'ignore', process.env.DINGLE_TEST_VERBOSE ? 'inherit' : 'ignore']
  });
  await waitHealthy();
  db = new DatabaseSync(DB_PATH);
});

after(async () => {
  child?.kill();
  await new Promise((r) => setTimeout(r, 300));
  try {
    db?.close();
  } catch {
    /* ignore */
  }
  for (const ext of ['', '-wal', '-shm']) {
    try {
      rmSync(`${DB_PATH}${ext}`, { force: true });
    } catch {
      /* ignore */
    }
  }
});

test('前置：owner / member / outsider / other 注册成功', async () => {
  const a = await register(owner, `h-owner${stamp}@test.dev`, '所有者');
  const b = await register(member, `h-member${stamp}@test.dev`, '成员');
  const c = await register(outsider, `h-outsider${stamp}@test.dev`, '外人');
  const e = await register(other, `h-other${stamp}@test.dev`, '旁人');
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  assert.equal(c.status, 201);
  assert.equal(e.status, 201);
});

test('重复邮箱注册：一次 201、一次 409（顺序验证并发唯一键兜底）', async () => {
  const first = await register(new Client(), `h-dup${stamp}@test.dev`, '重复');
  assert.equal(first.status, 201);
  const second = await new Client().post('/api/auth/register', {
    email: `h-dup${stamp}@test.dev`,
    password: 'dingle2026',
    name: '重复二号'
  });
  assert.equal(second.status, 409);
  assert.equal(second.body.error.code, 'CONFLICT');
});

test('非法 deadline 创建 201 且落库 null；settings 不含 weightMode', async () => {
  const res = await owner.post('/api/decisions', {
    title: '非法截止日决策',
    method: 'single_choice',
    options: [{ label: '甲' }, { label: '乙' }],
    settings: { deadline: 'not-a-date', visibility: 'link' }
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.decision.deadline, null);
  assert.equal(res.body.decision.settings.weightMode, undefined);
  deadlineDecisionId = res.body.decision.id;
});

test('非法 deadline 修改 200 且 deadline=null', async () => {
  const res = await owner.patch(`/api/decisions/${deadlineDecisionId}`, {
    settings: { deadline: '2026-13-99', visibility: 'link' }
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.decision.deadline, null);
});

test('投票后改 settings 返回 409；仅改标题 200', async () => {
  const made = await owner.post('/api/decisions', {
    title: '已有选票的决策',
    method: 'single_choice',
    options: [{ label: '赞成' }, { label: '反对' }],
    settings: { liveResult: false }
  });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  votedDecisionId = made.body.decision.id;
  await owner.post(`/api/decisions/${votedDecisionId}/join`);
  const ballot = await owner.put(`/api/decisions/${votedDecisionId}/ballot`, {
    payload: { optionId: 'o1' }
  });
  assert.equal(ballot.status, 200, JSON.stringify(ballot.body));

  const locked = await owner.patch(`/api/decisions/${votedDecisionId}`, {
    settings: { visibility: 'space', anonymity: 'full' }
  });
  assert.equal(locked.status, 409);
  assert.equal(locked.body.error.code, 'CONFLICT');

  const titleOnly = await owner.patch(`/api/decisions/${votedDecisionId}`, {
    title: '已有选票的决策（改名）'
  });
  assert.equal(titleOnly.status, 200);
  assert.equal(titleOnly.body.decision.title, '已有选票的决策（改名）');
});

test('截止后投票返回 410 GONE', async () => {
  const made = await owner.post('/api/decisions', {
    title: '已截止决策',
    method: 'single_choice',
    options: [{ label: '甲' }, { label: '乙' }]
  });
  const id = made.body.decision.id;
  // 直接把截止时间改成过去（不在此之前读详情，避免读路径自动关闭先把决策置为 closed）
  db.prepare('UPDATE decisions SET deadline = ? WHERE id = ?').run('2020-01-01T00:00:00.000Z', id);
  const ballot = await member.put(`/api/decisions/${id}/ballot`, { payload: { optionId: 'o1' } });
  assert.equal(ballot.status, 410);
  assert.equal(ballot.body.error.code, 'GONE');
  assert.match(ballot.body.error.message, /截止/);
});

test('showWhoNotVoted=false 时 notVotedCount 为 null', async () => {
  const made = await owner.post('/api/decisions', {
    title: '不公开未投票名单',
    method: 'single_choice',
    options: [{ label: '甲' }, { label: '乙' }],
    settings: { showWhoNotVoted: false }
  });
  hiddenVotedCountId = made.body.decision.id;
  const detail = await owner.get(`/api/decisions/${hiddenVotedCountId}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.decision.notVotedCount, null);

  const open = await owner.post('/api/decisions', {
    title: '默认公开未投票',
    method: 'single_choice',
    options: [{ label: '甲' }, { label: '乙' }]
  });
  const openDetail = await owner.get(`/api/decisions/${open.body.decision.id}`);
  assert.equal(openDetail.body.decision.notVotedCount, 1);
});

test('损坏 settings_json 行不影响列表与概览', async () => {
  db.prepare('UPDATE decisions SET settings_json = ? WHERE id = ?').run('{broken', votedDecisionId);
  const list = await owner.get('/api/decisions');
  assert.equal(list.status, 200);
  assert.ok(Array.isArray(list.body.items));
  const overview = await owner.get('/api/me/overview');
  assert.equal(overview.status, 200);
  assert.ok(Array.isArray(overview.body.openDecisions));
});

test('空间角色 PATCH 权限矩阵：owner 成功 / admin 403 / 改 owner 409 / 目标非成员 404', async () => {
  const space = await owner.post('/api/spaces', { name: '角色矩阵空间', purpose: 'club' });
  assert.equal(space.status, 201);
  ownerSpaceId = space.body.space.id;

  const invite = await owner.post(`/api/spaces/${ownerSpaceId}/invites`, { maxUses: 5, ttlHours: 24 });
  const joined = await member.post('/api/spaces/join', { code: invite.body.code });
  assert.equal(joined.status, 200);

  const memberRow = db
    .prepare('SELECT user_id FROM space_members WHERE space_id = ? AND user_id = ?')
    .get(
      ownerSpaceId,
      db.prepare('SELECT id FROM users WHERE email = ?').get(`h-member${stamp}@test.dev`).id
    );
  // owner 把成员提升为 admin → 200
  const promoteOk = await owner.patch(`/api/spaces/${ownerSpaceId}/members/${memberRow.user_id}`, {
    role: 'admin'
  });
  assert.equal(promoteOk.status, 200);
  const members = promoteOk.body.space.members;
  assert.equal(members.find((m) => m.id === memberRow.user_id).role, 'admin');

  // admin 无权升降级 → 403
  const byAdmin = await member.patch(`/api/spaces/${ownerSpaceId}/members/${memberRow.user_id}`, {
    role: 'member'
  });
  assert.equal(byAdmin.status, 403);

  // 不能修改 owner 角色 → 409
  const ownerRow = db.prepare('SELECT id FROM users WHERE email = ?').get(`h-owner${stamp}@test.dev`);
  const byOwnerTarget = await owner.patch(`/api/spaces/${ownerSpaceId}/members/${ownerRow.id}`, {
    role: 'admin'
  });
  assert.equal(byOwnerTarget.status, 409);

  // 目标非成员 → 404
  const stranger = db.prepare('SELECT id FROM users WHERE email = ?').get(`h-outsider${stamp}@test.dev`);
  const notMember = await owner.patch(`/api/spaces/${ownerSpaceId}/members/${stranger.id}`, {
    role: 'admin'
  });
  assert.equal(notMember.status, 404);

  // owner 撤销 admin 回 member → 200
  const demote = await owner.patch(`/api/spaces/${ownerSpaceId}/members/${memberRow.user_id}`, {
    role: 'member'
  });
  assert.equal(demote.status, 200);
});

test('邀请码 maxUses 不超发：用尽后第二次加入 403', async () => {
  const invite = await owner.post(`/api/spaces/${ownerSpaceId}/invites`, { maxUses: 1, ttlHours: 24 });
  const first = await outsider.post('/api/spaces/join', { code: invite.body.code });
  assert.equal(first.status, 200);
  const second = await other.post('/api/spaces/join', { code: invite.body.code });
  assert.equal(second.status, 403);
});

test('会话表存哈希：库内不是明文令牌，且原 Cookie 登录可用', async () => {
  const plain = owner.cookie('dg_sid');
  assert.ok(plain, 'Cookie 里应有会话令牌');
  const row = db
    .prepare('SELECT token, user_id FROM sessions WHERE user_id = ?')
    .get(db.prepare('SELECT id FROM users WHERE email = ?').get(`h-owner${stamp}@test.dev`).id);
  assert.ok(row, '会话记录应存在');
  assert.match(row.token, /^[0-9a-f]{64}$/);
  assert.notEqual(row.token, plain);
  // 原 Cookie 仍然可用
  const me = await owner.get('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, `h-owner${stamp}@test.dev`);
});

test('注销账号：本人决策/空间/会话/参与/事件清扫，其他用户数据完好', async () => {
  // 旁人先留一条决策，注销后应仍在
  const otherDecision = await other.post('/api/decisions', {
    title: '旁人留存决策',
    method: 'single_choice',
    options: [{ label: '甲' }, { label: '乙' }]
  });
  assert.equal(otherDecision.status, 201);

  const d = await register(disposable, `h-gone${stamp}@test.dev`, '待注销');
  assert.equal(d.status, 201);
  const dRow = db.prepare('SELECT id FROM users WHERE email = ?').get(`h-gone${stamp}@test.dev`);
  const dId = dRow.id;

  // 待注销账号自建空间 + 决策，并加入 owner 空间、投一票
  await disposable.post('/api/spaces', { name: '待注销空间', purpose: 'other' });
  await disposable.post('/api/decisions', {
    title: '待注销决策',
    method: 'single_choice',
    options: [{ label: '甲' }, { label: '乙' }]
  });
  await disposable.post(`/api/spaces/${ownerSpaceId}/join`);
  await disposable.post(`/api/decisions/${votedDecisionId}/join`);
  await disposable.put(`/api/decisions/${votedDecisionId}/ballot`, { payload: { optionId: 'o1' } });

  const before = {
    decisions: db.prepare('SELECT COUNT(*) c FROM decisions WHERE owner_id = ?').get(dId).c,
    spaces: db.prepare('SELECT COUNT(*) c FROM spaces WHERE owner_id = ?').get(dId).c,
    eventsUser: db.prepare("SELECT COUNT(*) c FROM events WHERE ref_type = 'user' AND ref_id = ?").get(dId).c
  };
  assert.ok(before.decisions >= 1);
  assert.ok(before.spaces >= 1);

  const del = await disposable.del('/api/me');
  assert.equal(del.status, 200);

  const count = (sql, ...p) => db.prepare(sql).get(...p).c;
  assert.equal(count('SELECT COUNT(*) c FROM users WHERE id = ?', dId), 0);
  assert.equal(count('SELECT COUNT(*) c FROM sessions WHERE user_id = ?', dId), 0);
  assert.equal(count('SELECT COUNT(*) c FROM participants WHERE user_id = ?', dId), 0);
  assert.equal(count('SELECT COUNT(*) c FROM decisions WHERE owner_id = ?', dId), 0);
  assert.equal(count('SELECT COUNT(*) c FROM spaces WHERE owner_id = ?', dId), 0);
  assert.equal(count("SELECT COUNT(*) c FROM events WHERE ref_type = 'user' AND ref_id = ?", dId), 0);
  const dSpaceIds = db
    .prepare('SELECT id FROM spaces WHERE owner_id = ?')
    .all(dId)
    .map((r) => r.id);
  if (dSpaceIds.length) {
    const ph = dSpaceIds.map(() => '?').join(',');
    assert.equal(
      db
        .prepare(`SELECT COUNT(*) c FROM events WHERE ref_type = 'space' AND ref_id IN (${ph})`)
        .get(...dSpaceIds).c,
      0
    );
  }

  // 其他用户数据完好：owner 与 other 的决策 / 空间仍在
  const ownerRow = db.prepare('SELECT id FROM users WHERE email = ?').get(`h-owner${stamp}@test.dev`);
  const otherRow = db.prepare('SELECT id FROM users WHERE email = ?').get(`h-other${stamp}@test.dev`);
  assert.ok(count('SELECT COUNT(*) c FROM decisions WHERE owner_id = ?', ownerRow.id) >= 1);
  assert.ok(count('SELECT COUNT(*) c FROM spaces WHERE owner_id = ?', ownerRow.id) >= 1);
  assert.ok(count('SELECT COUNT(*) c FROM decisions WHERE owner_id = ?', otherRow.id) >= 1);

  // 注销后 Cookie 失效
  const meAfter = await disposable.get('/api/auth/me');
  assert.equal(meAfter.body.user, null);
});

test('SSE 超限：429 在写响应头之前抛出，响应头未写', () => {
  function fakeRes() {
    return {
      headWritten: false,
      writeHead() {
        this.headWritten = true;
      },
      write() {},
      end() {},
      on() {},
      once() {}
    };
  }
  function fakeCtx(res) {
    return {
      res,
      req: { on() {}, once() {} },
      sent: false
    };
  }
  const res1 = fakeRes();
  subscribe(fakeCtx(res1), 'test-channel', { event: 'snapshot', data: {} }, { maxSubscribers: 1 });
  assert.equal(res1.headWritten, true);

  const res2 = fakeRes();
  let err;
  try {
    subscribe(fakeCtx(res2), 'test-channel', { event: 'snapshot', data: {} }, { maxSubscribers: 1 });
  } catch (e) {
    err = e;
  }
  assert.ok(err);
  assert.equal(err.status, 429);
  assert.equal(err.code, 'RATE_LIMITED');
  assert.equal(res2.headWritten, false);
});

test('已结束（closed）的决策：新参与者加入被拒 422，participantCount 不变', async () => {
  const made = await owner.post('/api/decisions', {
    title: '已结束不可加入',
    method: 'single_choice',
    options: [{ label: '甲' }, { label: '乙' }]
  });
  assert.equal(made.status, 201);
  const id = made.body.decision.id;
  const close = await owner.post(`/api/decisions/${id}/close`);
  assert.equal(close.status, 200);
  assert.equal(close.body.decision.status, 'closed');

  const before = await owner.get(`/api/decisions/${id}`);
  const participantCount = before.body.decision.participantCount;

  const newcomer = new Client();
  const join = await newcomer.post(`/api/decisions/${id}/join`, { name: '旁听新人' });
  assert.equal(join.status, 422);
  assert.equal(join.body.error.code, 'INVALID_STATE');

  const after = await owner.get(`/api/decisions/${id}`);
  assert.equal(after.body.decision.participantCount, participantCount);
});

test('已取消（canceled）的决策：新参与者加入被拒 422，participantCount 不变', async () => {
  const made = await owner.post('/api/decisions', {
    title: '已取消不可加入',
    method: 'single_choice',
    options: [{ label: '甲' }, { label: '乙' }]
  });
  const id = made.body.decision.id;
  const cancel = await owner.patch(`/api/decisions/${id}`, { status: 'canceled' });
  assert.equal(cancel.status, 200);

  const before = await owner.get(`/api/decisions/${id}`);
  const participantCount = before.body.decision.participantCount;

  const newcomer = new Client();
  const join = await newcomer.post(`/api/decisions/${id}/join`, { name: '旁听新人' });
  assert.equal(join.status, 422);
  assert.equal(join.body.error.code, 'INVALID_STATE');

  const after = await owner.get(`/api/decisions/${id}`);
  assert.equal(after.body.decision.participantCount, participantCount);
});

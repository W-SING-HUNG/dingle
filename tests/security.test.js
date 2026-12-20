/**
 * 安全加固回归测试：越权（IDOR）、CSRF、匿名/凭据门槛、原型污染、路径穿越、账号导出与注销。
 * 运行：node --test tests/security.test.js
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { rmSync } from 'node:fs';
import os from 'node:os';
import { checkOrigin } from '../server/http.js';

const PORT = 8917;
const BASE = `http://127.0.0.1:${PORT}`;
const DB_PATH = join(os.tmpdir(), `dingle-security-${Date.now()}.db`);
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
  async req(method, path, body, headers = {}) {
    const h = { ...headers };
    if (this.cookies.size) {
      h.Cookie = [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    }
    if (body !== undefined) h['Content-Type'] = 'application/json';
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: h,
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
  get(p, h) {
    return this.req('GET', p, undefined, h);
  }
  post(p, b, h) {
    return this.req('POST', p, b ?? {}, h);
  }
  put(p, b, h) {
    return this.req('PUT', p, b ?? {}, h);
  }
  del(p, h) {
    return this.req('DELETE', p, undefined, h);
  }
}

const stamp = Date.now();
const owner = new Client();
const other = new Client();
const anon = new Client();

let splitId;
let scheduleId;
let liveDecisionId;
let hiddenDecisionId;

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
  const a = await register(owner, `sec-a${stamp}@test.dev`, '安全甲');
  const b = await register(other, `sec-b${stamp}@test.dev`, '安全乙');
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
});

test('越权：分账方案只能被创建者读取', async () => {
  const created = await owner.post('/api/splits', {
    kind: 'bill',
    title: '私密 AA',
    payload: {
      currency: 'CNY',
      members: [
        { id: 'm1', name: '甲' },
        { id: 'm2', name: '乙' }
      ],
      expenses: [{ id: 'e1', payer: 'm1', amountCents: 1000, participants: ['m1', 'm2'] }]
    }
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  splitId = created.body.split.id;

  const asOther = await other.get(`/api/splits/${splitId}`);
  assert.equal(asOther.status, 404, '他人不能读到分账方案');
  const asAnon = await anon.get(`/api/splits/${splitId}`);
  assert.equal(asAnon.status, 401, '未登录不能读到分账方案');
  const asOwner = await owner.get(`/api/splits/${splitId}`);
  assert.equal(asOwner.status, 200, '创建者本人可以读取');
});

test('越权：排班表只能被创建者读取与导出 ICS', async () => {
  const created = await owner.post('/api/schedules', {
    title: '私密值日',
    payload: {
      slots: [{ id: 's1', label: '周一', date: '2026-12-16', need: 1 }],
      members: [
        { id: 'm1', name: '甲', min: 0, max: 2 },
        { id: 'm2', name: '乙', min: 0, max: 2 }
      ],
      availability: {},
      rules: {}
    }
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  scheduleId = created.body.schedule.id;

  const asOther = await other.get(`/api/schedules/${scheduleId}`);
  assert.equal(asOther.status, 404, '他人不能读到排班表');
  const icsAsOther = await other.get(`/api/schedules/${scheduleId}/ics`);
  assert.equal(icsAsOther.status, 404, '他人不能导出 ICS');
  const icsAsAnon = await anon.get(`/api/schedules/${scheduleId}/ics`);
  assert.equal(icsAsAnon.status, 401, '未登录不能导出 ICS');
  const icsAsOwner = await owner.get(`/api/schedules/${scheduleId}/ics`);
  assert.equal(icsAsOwner.status, 200, '创建者本人可以导出 ICS');
});

test('CSRF：Origin 不匹配被拒；Referer 回退校验；缺两者放行非浏览器请求', async () => {
  // 真实浏览器跨站请求：带恶意 Origin，被拒
  const evilOrigin = await anon.post(
    '/api/decisions',
    {
      title: '跨站',
      method: 'single_choice',
      options: [{ label: 'A' }, { label: 'B' }]
    },
    { Origin: 'https://evil.example' }
  );
  assert.equal(evilOrigin.status, 403);

  // Referer 回退与缺省放行走纯函数校验（Referer 是 fetch 受限头，无法经 HTTP 下发）
  const host = '127.0.0.1:8917';
  assert.equal(checkOrigin({ headers: { host, referer: 'https://evil.example/page' } }), false);
  assert.equal(checkOrigin({ headers: { host, referer: 'http://127.0.0.1:8917/home' } }), true);
  assert.equal(checkOrigin({ headers: { host } }), true);
  assert.equal(checkOrigin({ headers: { host, origin: 'https://evil.example' } }), false);

  // 无 Origin / 无 Referer：判定为脚本客户端，不按 CSRF 拒绝（走到业务校验，而不是 403）
  const bare = await anon.post('/api/decisions', {
    title: '裸请求',
    method: 'single_choice',
    options: [{ label: 'A' }, { label: 'B' }]
  });
  assert.notEqual(bare.status, 403);
});

test('凭据门槛：未开启实时结果的开放决策，非管理者不能提前导出选票明细', async () => {
  const made = await owner.post('/api/decisions', {
    title: '闭门表决',
    method: 'single_choice',
    options: [{ label: '赞成' }, { label: '反对' }],
    settings: { liveResult: false, anonymity: 'full' }
  });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  hiddenDecisionId = made.body.decision.id;

  const guestJoin = await anon.post(`/api/decisions/${hiddenDecisionId}/join`, { name: '旁听者' });
  assert.equal(guestJoin.status, 200);

  const evAsAnon = await anon.get(`/api/decisions/${hiddenDecisionId}/evidence`);
  assert.equal(evAsAnon.status, 403, '非管理者不能提前导出凭据');
  const evAsOwner = await owner.get(`/api/decisions/${hiddenDecisionId}/evidence`);
  assert.equal(evAsOwner.status, 200, '管理者可以导出凭据');
});

test('正常实时决策：参与者可看到聚合结果，接口不泄露他人身份字段', async () => {
  const made = await owner.post('/api/decisions', {
    title: '公开投票',
    method: 'ranking',
    options: [{ label: '火锅' }, { label: '烧烤' }, { label: '日料' }],
    settings: { anonymity: 'full', liveResult: true }
  });
  assert.equal(made.status, 201);
  liveDecisionId = made.body.decision.id;
  const join = await anon.post(`/api/decisions/${liveDecisionId}/join`, { name: '路人' });
  assert.equal(join.status, 200);
  const detail = await anon.get(`/api/decisions/${liveDecisionId}`);
  assert.equal(detail.status, 200);
  const raw = JSON.stringify(detail.body);
  assert.equal(raw.includes('guest_key'), false);
  assert.equal(raw.includes('pass_hash'), false);
  assert.equal(detail.body.decision.participants, null, '全匿名时不返回参与者名单');
});

test('原型污染：body 里的 __proto__ / constructor 键被剥离，不造成污染或 500', async () => {
  const res = await owner.post('/api/decisions', {
    title: '污染尝试',
    method: 'single_choice',
    options: [{ label: 'A' }, { label: 'B' }],
    settings: { liveResult: true },
    __proto__: { polluted: true },
    constructor: { prototype: { polluted: true } }
  });
  // 不应是 500；创建成功或业务校验拒绝都算通过
  assert.ok(res.status !== 500, `状态码 ${res.status}`);
  if (res.status === 201) {
    assert.equal({}.polluted, undefined);
  }
});

test('路径穿越：拿不到服务端源码或数据库文件', async () => {
  const attempts = [
    '/../server/db.js',
    '/..%2f..%2fserver%2fdb.js',
    '/%2e%2e/server/db.js',
    '/../data/dingle.db'
  ];
  for (const p of attempts) {
    const res = await anon.get(p);
    const looksLikeSource = res.text.includes('CREATE TABLE') || res.text.includes('pass_hash');
    assert.equal(looksLikeSource, false, `${p} 不应返回服务端文件内容`);
  }
});

test('个人数据导出：登录可下载本人数据，未登录被拒', async () => {
  const ok = await owner.post('/api/me/export');
  assert.equal(ok.status, 200);
  assert.equal(ok.body.profile.name, '安全甲');
  assert.ok(Array.isArray(ok.body.ballots));
  assert.equal(ok.body.profile.pass_hash, undefined);

  const noAuth = await anon.post('/api/me/export');
  assert.equal(noAuth.status, 401);
});

test('账号注销：删除本人账号后会话失效、数据不可见', async () => {
  const disposable = new Client();
  const reg = await register(disposable, `sec-del${stamp}@test.dev`, '待删除');
  assert.equal(reg.status, 201);
  const meBefore = await disposable.get('/api/auth/me');
  assert.equal(meBefore.body.user?.name, '待删除');

  const del = await disposable.del('/api/me');
  assert.equal(del.status, 200);

  const meAfter = await disposable.get('/api/auth/me');
  assert.equal(meAfter.body.user, null);
});

test('复核接口：选票数量超上限被拒绝', async () => {
  const ballots = Array.from({ length: 501 }, (_, i) => ({
    participantId: `p_${i}`,
    weight: 1,
    payload: { optionId: 'o1' }
  }));
  const res = await anon.post('/api/decisions/x/verify', {
    evidence: { decisionId: 'x', method: 'single_choice', options: [{ id: 'o1', label: 'A' }], ballots }
  });
  assert.equal(res.status, 400);
});

test('邀请码为加密随机串，格式符合前缀 + 十六进制', async () => {
  const space = await owner.post('/api/spaces', { name: '码格式空间', purpose: 'club' });
  assert.equal(space.status, 201);
  const inv = await owner.post(`/api/spaces/${space.body.space.id}/invites`, {});
  assert.equal(inv.status, 201);
  assert.match(inv.body.code, /^J[0-9A-F]{12}$/);
  assert.ok(inv.body.code.length >= 13);
});

/**
 * 概览接口「最近动态」标题回传：决策 / 分账 / 排班 / 空间事件带上目标标题。
 * 独立服务 + 独立数据库（系统临时目录），真实 HTTP 流程。
 * 运行：node --test tests/me-activity-title.test.js
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { rmSync } from 'node:fs';
import os from 'node:os';

const PORT = 8921;
const BASE = `http://127.0.0.1:${PORT}`;
const DB_PATH = join(os.tmpdir(), `dingle-me-activity-${Date.now()}.db`);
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
    return { status: res.status, body: json };
  }
  get(p) {
    return this.req('GET', p);
  }
  post(p, b) {
    return this.req('POST', p, b ?? {});
  }
}

const stamp = Date.now();
const owner = new Client();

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

test('注册并创建决策后，概览动态带回决策标题', async () => {
  const reg = await owner.post('/api/auth/register', {
    email: `me-activity-${stamp}@test.dev`,
    password: 'dingle2026',
    name: '动态标题用户'
  });
  assert.equal(reg.status, 201);

  const decisionTitle = '测试标题：周末出行方案';
  const made = await owner.post('/api/decisions', {
    title: decisionTitle,
    method: 'single_choice',
    options: [{ label: '甲方案' }, { label: '乙方案' }],
    settings: { liveResult: true, visibility: 'link' }
  });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const decisionId = made.body.decision.id;

  const overview = await owner.get('/api/me/overview');
  assert.equal(overview.status, 200, JSON.stringify(overview.body));
  const activity = overview.body.activity || [];
  const mine = activity.find((a) => a.refType === 'decision' && a.refId === decisionId);
  assert.ok(mine, '概览动态中应包含刚创建的决策');
  assert.equal(mine.title, decisionTitle);
});

test('无目标对象的事件标题回落 null，不报错', async () => {
  const overview = await owner.get('/api/me/overview');
  assert.equal(overview.status, 200);
  const activity = overview.body.activity || [];
  const login = activity.find((a) => a.kind === 'user.login');
  if (login) assert.equal(login.title, null);
  for (const item of activity) {
    assert.ok(item.title === null || typeof item.title === 'string');
  }
});

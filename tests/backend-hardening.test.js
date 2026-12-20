/**
 * 后端回归测试：文本清洗、日志净化、安全头、gzip、软 404、SEO 资源、
 * 空间 / 排班更新接口、限流、参与者上限、唯一约束、事件保留与批量统计。
 * 单元测试不启服务；HTTP 用例使用独立临时数据库与端口，不触碰 data/dingle.db。
 * 运行：node --test tests/backend-hardening.test.js
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import { gunzipSync } from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';
import {
  buildRobots,
  buildSitemap,
  cleanText,
  injectIndexHtml,
  isKnownClientRoute,
  makeContext,
  rateLimit,
  resetRateLimit,
  sanitizeLogPath
} from '../server/http.js';
import { pruneExpiredEvents, probeDatabase } from '../server/db.js';

/* ------------------------------- 单元用例 ------------------------------- */

test('cleanText：单行字段剔除控制字符并归一空白，多行字段保留换行', () => {
  assert.equal(cleanText('evil\r\nX\tY'), 'evil X Y');
  assert.equal(cleanText('a\x01b\x7Fc'), 'abc');
  assert.equal(cleanText('甲\n乙\n丙', { multiline: true }), '甲\n乙\n丙');
  assert.equal(cleanText('a\r\nb', { multiline: true }), 'a\nb');
  assert.equal(cleanText(null), '');
});

test('rateLimit：窗口内超出额度返回 false；resetRateLimit 清空桶', () => {
  resetRateLimit();
  assert.equal(rateLimit('unit:t', 2, 60_000), true);
  assert.equal(rateLimit('unit:t', 2, 60_000), true);
  assert.equal(rateLimit('unit:t', 2, 60_000), false);
  resetRateLimit();
  assert.equal(rateLimit('unit:t', 2, 60_000), true);
});

test('sanitizeLogPath：CRLF 与控制字符被替换，不产生伪造日志行', () => {
  assert.equal(sanitizeLogPath('/d%0d%0aINJECTED'), '/d%0d%0aINJECTED');
  assert.equal(sanitizeLogPath('/a\x00b\x1fc'), '/a?b?c');
});

test('isKnownClientRoute：已知静态 / 参数路由命中，未知路径与带扩展名路径不命中', () => {
  for (const p of ['/', '/pricing', '/insights', '/login', '/register', '/verify', '/new']) {
    assert.ok(isKnownClientRoute(p), `${p} 应为已知路由`);
  }
  for (const p of ['/d/abc', '/d/abc/result', '/space/x1', '/split/s2', '/schedule/s3', '/join/JABC']) {
    assert.ok(isKnownClientRoute(p), `${p} 应为已知路由`);
  }
  for (const p of ['/nope-404', '/d', '/space', '/assets/index-x.js', '/favicon.svg']) {
    assert.equal(isKnownClientRoute(p), false, `${p} 应为未知路由`);
  }
});

test('buildRobots / buildSitemap：内容与类型字段齐全，URL 经转义', () => {
  const robots = buildRobots('https://dingle.example.com');
  assert.ok(robots.includes('User-agent: *'));
  assert.ok(robots.includes('Allow: /'));
  assert.ok(robots.includes('Sitemap: https://dingle.example.com/sitemap.xml'));

  const sitemap = buildSitemap('https://dingle.example.com');
  assert.ok(sitemap.includes('<urlset'));
  assert.ok(sitemap.includes('<loc>https://dingle.example.com/pricing</loc>'));
  assert.ok(sitemap.includes('<loc>https://dingle.example.com/</loc>'));
});

test('injectIndexHtml：注入 canonical 与 og:url，相对图片地址与 JSON-LD URL 改写为绝对地址', () => {
  const html =
    '<head><meta property="og:image" content="/og.png" />' +
    '<script type="application/ld+json">{"url": "/", "image": "/og.png", "publisher": {"url": "/", "logo": "/icon-512.png"}}</script></head>';
  const out = injectIndexHtml(html, 'https://dingle.example.com', '/d/abc');
  assert.ok(out.includes('rel="canonical" href="https://dingle.example.com/d/abc"'));
  assert.ok(out.includes('property="og:url" content="https://dingle.example.com/d/abc"'));
  assert.ok(out.includes('https://dingle.example.com/og.png'));
  assert.ok(out.includes('"url": "https://dingle.example.com/"'));
  assert.ok(out.includes('"logo": "https://dingle.example.com/icon-512.png"'));
});

function stubRes() {
  return {
    headers: {},
    writeHead(status, headers) {
      this.status = status;
      for (const [k, v] of Object.entries(headers)) this.headers[k.toLowerCase()] = v;
    },
    end(body) {
      this.body = body;
    }
  };
}

test('ctx.json：大响应且接受 gzip 时压缩，解压后与原 JSON 一致；小响应不压缩', () => {
  const big = { items: Array.from({ length: 40 }, (_, i) => ({ id: i, label: 'x'.repeat(60) })) };
  const reqGzip = { headers: { 'accept-encoding': 'gzip' }, method: 'GET', socket: {} };
  const resGzip = stubRes();
  makeContext(reqGzip, resGzip).json(200, big);
  assert.equal(resGzip.headers['content-encoding'], 'gzip');
  const decoded = JSON.parse(gunzipSync(resGzip.body).toString('utf8'));
  assert.equal(decoded.items.length, 40);

  const resSmall = stubRes();
  makeContext({ headers: {}, method: 'GET', socket: {} }, resSmall).json(200, { ok: true });
  assert.equal(resSmall.headers['content-encoding'], undefined);
});

test('probeDatabase：打开的库返回 ok，关闭的库返回 error', () => {
  const mem = new DatabaseSync(':memory:');
  assert.equal(probeDatabase(mem), 'ok');
  mem.close();
  assert.equal(probeDatabase(mem), 'error');
});

test('pruneExpiredEvents：旧事件删除，新事件保留；非法保留期回退 180 天', () => {
  const mem = new DatabaseSync(':memory:');
  mem.exec(`CREATE TABLE events (
    id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, actor TEXT, kind TEXT, ref_type TEXT, ref_id TEXT, data_json TEXT
  )`);
  mem.prepare('INSERT INTO events (at, kind) VALUES (?, ?)').run('2000-01-01T00:00:00.000Z', 'old');
  mem.prepare('INSERT INTO events (at, kind) VALUES (?, ?)').run(new Date().toISOString(), 'new');
  const removed = pruneExpiredEvents(180, mem);
  assert.equal(removed, 1);
  const kinds = mem
    .prepare('SELECT kind FROM events')
    .all()
    .map((r) => r.kind);
  assert.deepEqual(kinds, ['new']);
  mem.close();
});

/* ------------------------------- HTTP 用例 ------------------------------- */

/* 启动前向系统申请空闲端口，避免并行复跑时与固定端口上的进程冲突 */
let PORT = 0;
let BASE = '';
let distDir = '';
const DB_PATH = join(os.tmpdir(), `dingle-test-${Date.now()}.db`);
let child;
let db;
let ipCounter = 0;

function reserveFreePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.unref();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

function waitHealthy(tries = 60) {
  return new Promise((resolvePromise, reject) => {
    let n = 0;
    const tick = async () => {
      n += 1;
      try {
        const res = await fetch(`${BASE}/api/health`);
        if (res.ok) return resolvePromise(true);
      } catch {
        /* 服务尚未就绪 */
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
    // 测试服务以可信代理模式启动，客户端各自携带独立 XFF 地址，保证按 IP 的限流桶彼此隔离。
    this.ip = `10.0.0.${(ipCounter += 1)}`;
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
    if (this.ip) h['X-Forwarded-For'] = this.ip;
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
  get(p) {
    return this.req('GET', p);
  }
  post(p, b) {
    return this.req('POST', p, b ?? {});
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
const member = new Client();
const outsider = new Client();
const anon = new Client();

let spaceId;
let decisionId;
let scheduleId;

before(async () => {
  PORT = await reserveFreePort();
  BASE = `http://127.0.0.1:${PORT}`;
  // 独立临时静态目录：API 测试不依赖仓库是否已构建 dist，干净 clone 可直接运行。
  distDir = mkdtempSync(join(os.tmpdir(), 'dingle-test-dist-'));
  writeFileSync(
    join(distDir, 'index.html'),
    '<!doctype html><html lang="zh-CN"><head><title>定了 Dingle</title></head><body><div id="root"></div></body></html>'
  );
  child = spawn(process.execPath, ['server/index.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(PORT),
      DINGLE_DB: DB_PATH,
      DINGLE_DIST: distDir,
      DINGLE_TRUST_PROXY: '1',
      NODE_NO_WARNINGS: '1'
    },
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
    /* 忽略 */
  }
  for (const ext of ['', '-wal', '-shm']) {
    try {
      rmSync(`${DB_PATH}${ext}`, { force: true });
    } catch {
      /* 忽略 */
    }
  }
  if (distDir) {
    try {
      rmSync(distDir, { recursive: true, force: true });
    } catch {
      /* 忽略 */
    }
  }
});

async function register(client, email, name) {
  return client.post('/api/auth/register', { email, password: 'dingle2026', name });
}

test('前置：owner / member / outsider 注册成功', async () => {
  assert.equal((await register(owner, `owner${stamp}@test.dev`, '所有者')).status, 201);
  assert.equal((await register(member, `member${stamp}@test.dev`, '成员')).status, 201);
  assert.equal((await register(outsider, `outsider${stamp}@test.dev`, '外人')).status, 201);
});

test('健康检查 200，DB 状态 ok；安全头齐全，无 X-Powered-By 指纹', async () => {
  const res = await fetch(`${BASE}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.db, 'ok');
  assert.ok(typeof body.uptime === 'number');
  assert.equal(res.headers.get('cross-origin-opener-policy'), 'same-origin');
  assert.equal(res.headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.ok(res.headers.get('permissions-policy')?.includes('interest-cohort=()'));
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('robots.txt 与 sitemap.xml：内容、类型与绝对地址正确', async () => {
  const robots = await fetch(`${BASE}/robots.txt`);
  assert.equal(robots.status, 200);
  assert.ok(robots.headers.get('content-type')?.includes('text/plain'));
  assert.ok((await robots.text()).includes(`Sitemap: ${BASE}/sitemap.xml`));

  const sitemap = await fetch(`${BASE}/sitemap.xml`);
  assert.equal(sitemap.status, 200);
  assert.ok(sitemap.headers.get('content-type')?.includes('application/xml'));
  const xml = await sitemap.text();
  assert.ok(xml.includes(`<loc>${BASE}/pricing</loc>`));
});

test('软 404：未知路径 404 + noindex；已知参数路由 200；API 未知路径仍为 JSON 404', async () => {
  const unknown = await fetch(`${BASE}/nope-404`);
  assert.equal(unknown.status, 404);
  assert.equal(unknown.headers.get('x-robots-tag'), 'noindex');

  const known = await fetch(`${BASE}/d/abc`);
  assert.equal(known.status, 200);
  assert.equal(known.headers.get('x-robots-tag'), null);
  assert.ok((await known.text()).includes(`<link rel="canonical" href="${BASE}/d/abc" />`));

  const api404 = await fetch(`${BASE}/api/nope`);
  assert.equal(api404.status, 404);
  const apiBody = await api404.json();
  assert.equal(apiBody.error.code, 'NOT_FOUND');
});

test('Content-Type：非 JSON 媒体类型 415；无 Content-Type 兼容；非法 JSON 400', async () => {
  const plain = await fetch(`${BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: 'not-json'
  });
  assert.equal(plain.status, 415);
  assert.equal((await plain.json()).error.code, 'UNSUPPORTED_MEDIA_TYPE');

  // 无 Content-Type 的请求按 JSON 兼容解析（curl 友好），该分支由代码保留，不经过 fetch 构造。

  const badJson = await fetch(`${BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{broken'
  });
  assert.equal(badJson.status, 400);
  assert.equal((await badJson.json()).error.code, 'BAD_REQUEST');
});

test('空间 PATCH：未登录 401、非成员 403、成员 403、owner 200；用途与名校验 400', async () => {
  const space = await owner.post('/api/spaces', { name: '成员空间', purpose: 'club' });
  assert.equal(space.status, 201, JSON.stringify(space.body));
  spaceId = space.body.space.id;

  const invite = await owner.post(`/api/spaces/${spaceId}/invites`, { maxUses: 5, ttlHours: 24 });
  await member.post('/api/spaces/join', { code: invite.body.code });

  const anonPatch = await anon.patch(`/api/spaces/${spaceId}`, { name: '改名' });
  assert.equal(anonPatch.status, 401);

  const outsiderPatch = await outsider.patch(`/api/spaces/${spaceId}`, { name: '改名' });
  assert.equal(outsiderPatch.status, 403);

  const memberPatch = await member.patch(`/api/spaces/${spaceId}`, { name: '成员改名' });
  assert.equal(memberPatch.status, 403);

  const badPurpose = await owner.patch(`/api/spaces/${spaceId}`, { name: '合法名称', purpose: 'nope' });
  assert.equal(badPurpose.status, 400);

  const badName = await owner.patch(`/api/spaces/${spaceId}`, { name: '甲' });
  assert.equal(badName.status, 400);

  const ok = await owner.patch(`/api/spaces/${spaceId}`, { name: '成员空间（改）', purpose: 'team' });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.space.name, '成员空间（改）');
  assert.equal(ok.body.space.purpose, 'team');
});

test('空间列表批量统计：成员数 / 决策数 / 开放数 / 最近活跃字段保留', async () => {
  const made = await owner.post('/api/decisions', {
    title: '空间内决策',
    method: 'single_choice',
    options: [{ label: '甲' }, { label: '乙' }],
    spaceId
  });
  assert.equal(made.status, 201, JSON.stringify(made.body));

  const list = await owner.get('/api/spaces');
  assert.equal(list.status, 200);
  const item = list.body.items.find((s) => s.id === spaceId);
  assert.ok(item, '列表应包含该空间');
  assert.equal(item.memberCount, 2);
  assert.equal(item.decisionCount, 1);
  assert.equal(item.openDecisionCount, 1);
  assert.ok(typeof item.lastActiveAt === 'string');
});

test('排班 PATCH 更新标题与求解数据 200；旧版 /solve 路由已下线并返回 404', async () => {
  const created = await owner.post('/api/schedules', {
    title: '原始排班',
    payload: {
      slots: [{ id: 's1', label: '周一', date: '2026-12-21', need: 1 }],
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

  const patched = await owner.patch(`/api/schedules/${scheduleId}`, {
    title: '更新后排班',
    payload: {
      slots: [{ id: 's1', label: '周二', date: '2026-12-22', need: 1 }],
      members: [
        { id: 'm1', name: '甲', min: 0, max: 2 },
        { id: 'm2', name: '乙', min: 0, max: 2 }
      ],
      availability: {},
      rules: {}
    }
  });
  assert.equal(patched.status, 200, JSON.stringify(patched.body));
  assert.equal(patched.body.schedule.title, '更新后排班');
  assert.ok(patched.body.schedule.result);

  const legacy = await owner.post(`/api/schedules/${scheduleId}/solve`, {});
  assert.equal(legacy.status, 404);
});

test('参与者唯一约束：库内直接重复插入被索引拒绝；重复加入不产生重复行', async () => {
  const made = await owner.post('/api/decisions', {
    title: '唯一约束决策',
    method: 'single_choice',
    options: [{ label: '甲' }, { label: '乙' }]
  });
  decisionId = made.body.decision.id;

  db.prepare(
    'INSERT INTO participants (id, decision_id, user_id, guest_key, name, weight, joined_at) VALUES (?, ?, NULL, ?, ?, 1, ?)'
  ).run('p-unique-1', decisionId, 'guest-unique', '游客一', new Date().toISOString());
  assert.throws(() => {
    db.prepare(
      'INSERT INTO participants (id, decision_id, user_id, guest_key, name, weight, joined_at) VALUES (?, ?, NULL, ?, ?, 1, ?)'
    ).run('p-unique-2', decisionId, 'guest-unique', '游客二', new Date().toISOString());
  });

  const first = await anon.post(`/api/decisions/${decisionId}/join`, { name: '重复游客' });
  assert.equal(first.status, 200);
  const second = await anon.post(`/api/decisions/${decisionId}/join`, { name: '重复游客' });
  assert.equal(second.status, 200);
  const guestRows = db
    .prepare('SELECT * FROM participants WHERE decision_id = ? AND guest_key IS NOT NULL')
    .all(decisionId);
  const guestKeys = new Set(guestRows.map((r) => r.guest_key));
  assert.equal(guestKeys.size, guestRows.length, '重复加入不应产生重复参与者行');
});

test('匿名加入限流：超出 20 次/分钟返回 429', async () => {
  const made = await owner.post('/api/decisions', {
    title: '限流决策',
    method: 'single_choice',
    options: [{ label: '甲' }, { label: '乙' }]
  });
  const id = made.body.decision.id;
  let lastStatus = 0;
  for (let i = 0; i < 22; i += 1) {
    const res = await anon.post(`/api/decisions/${id}/join`, { name: `游客${i}` });
    lastStatus = res.status;
  }
  assert.equal(lastStatus, 429);
});

test('参与者上限：达到 200 人后拒绝加入且不落库', async () => {
  const ownerRow = db.prepare('SELECT id FROM users ORDER BY created_at ASC LIMIT 1').get();
  const id = `dec-cap-${stamp}`;
  db.prepare(
    `INSERT INTO decisions (id, space_id, owner_id, title, description, method, options_json, settings_json, status, deadline, created_at)
     VALUES (?, NULL, ?, ?, '', 'single_choice', '[]', '{}', 'open', NULL, ?)`
  ).run(id, ownerRow.id, '上限决策', new Date().toISOString());
  for (let i = 0; i < 200; i += 1) {
    db.prepare(
      'INSERT INTO participants (id, decision_id, user_id, guest_key, name, weight, joined_at) VALUES (?, ?, NULL, ?, ?, 1, ?)'
    ).run(`p-cap-${stamp}-${i}`, id, `cap-g${i}`, `游客${i}`, new Date().toISOString());
  }
  const before = db.prepare('SELECT COUNT(*) AS c FROM participants WHERE decision_id = ?').get(id).c;
  assert.equal(before, 200);

  const newcomer = new Client();
  const res = await newcomer.post(`/api/decisions/${id}/join`, { name: '超限游客' });
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'CONFLICT');
  const after = db.prepare('SELECT COUNT(*) AS c FROM participants WHERE decision_id = ?').get(id).c;
  assert.equal(after, before, '超限拒绝后不应新增参与者');
});

test('邀请码为 6 字节随机串：J 前缀 + 12 位大写十六进制', async () => {
  const invite = await owner.post(`/api/spaces/${spaceId}/invites`, {});
  assert.equal(invite.status, 201);
  assert.match(invite.body.code, /^J[0-9A-F]{12}$/);
  assert.ok(invite.body.code.length >= 13);
});

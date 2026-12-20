#!/usr/bin/env node
/**
 * 定了 Dingle —— 本机并发压测脚本。
 *
 * 用 node:http + keep-alive 连接池发压，衡量的是服务端能力：
 * undici 的 fetch 默认对同源复用连接数有限，用它压测会把客户端排队算进延迟，
 * 测出来的是"客户端慢"而不是"服务端慢"。
 *
 * 覆盖：静态 HTML、静态 JS、健康检查、登录写接口、需鉴权的列表接口、404 路径。
 *
 * 用法：
 *   node scripts/loadtest.mjs
 *   BASE=http://127.0.0.1:8787 TOTAL=2000 CONC=100 node scripts/loadtest.mjs
 *
 * 注意：登录接口默认限流 20 次/分钟/IP；默认 TOTAL=1000 时登录场景会出现大量 429
 * （429 不计失败，但该场景的 rps / 延迟受限流影响）。
 * 输出：每项 rps、p50/p90/p95/p99/max、状态码分布。有 5xx 或连接错误时退出码为 1。
 */
import http from 'node:http';
import { request as httpRequest } from 'node:http';

const BASE = new URL(process.env.BASE || 'http://127.0.0.1:8787');
const TOTAL = Number(process.env.TOTAL || 1000);
const CONC = Number(process.env.CONC || 50);
const EMAIL = process.env.EMAIL || 'demo@dingle.app';
const PASS = process.env.PASS || 'dingle2026';

const agent = new http.Agent({ keepAlive: true, maxSockets: CONC + 10 });

function call(pathname, { method = 'GET', body = null, cookie = null, headers = {} } = {}) {
  return new Promise((resolve) => {
    const payload = body ? Buffer.from(JSON.stringify(body)) : null;
    const req = httpRequest(
      {
        host: BASE.hostname,
        port: BASE.port || 80,
        path: pathname,
        method,
        agent,
        headers: {
          accept: '*/*',
          ...(payload ? { 'content-type': 'application/json', 'content-length': payload.length } : {}),
          ...(cookie ? { cookie } : {}),
          ...headers
        }
      },
      (res) => {
        res.resume();
        res.on('end', () => resolve({ status: res.statusCode }));
      }
    );
    req.on('error', () => resolve({ status: -1 }));
    if (payload) req.write(payload);
    req.end();
  });
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

async function runPool(total, concurrency, fn) {
  const latencies = [];
  const statuses = new Map();
  let cursor = 0;
  const startedAt = process.hrtime.bigint();

  async function worker() {
    while (true) {
      const index = cursor++;
      if (index >= total) return;
      const t0 = process.hrtime.bigint();
      const { status } = await fn(index);
      latencies.push(Number(process.hrtime.bigint() - t0) / 1e6);
      statuses.set(status, (statuses.get(status) ?? 0) + 1);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, total) }, worker));
  const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
  const sorted = [...latencies].sort((a, b) => a - b);
  return {
    rps: (total / elapsedMs) * 1000,
    statuses: Object.fromEntries([...statuses.entries()].sort((a, b) => a[0] - b[0])),
    p50: percentile(sorted, 50),
    p90: percentile(sorted, 90),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
    max: sorted[sorted.length - 1] ?? 0
  };
}

async function login() {
  return new Promise((resolve, reject) => {
    const payload = Buffer.from(JSON.stringify({ email: EMAIL, password: PASS }));
    const req = httpRequest(
      {
        host: BASE.hostname,
        port: BASE.port || 80,
        path: '/api/auth/login',
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'content-length': payload.length,
          origin: BASE.origin
        }
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          if (res.statusCode !== 200) {
            reject(new Error(`登录失败 ${res.statusCode}: ${Buffer.concat(chunks).toString()}`));
            return;
          }
          const raw = res.headers['set-cookie'] || [];
          resolve(raw.map((c) => c.split(';')[0]).join('; '));
        });
      }
    );
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

const scenarios = [
  ['GET / (静态 HTML)', () => call('/', { headers: { accept: 'text/html' } })],
  ['GET /api/health', () => call('/api/health')],
  [
    'POST /api/auth/login',
    () => call('/api/auth/login', { method: 'POST', body: { email: EMAIL, password: PASS } })
  ]
];

const entry = process.env.ENTRY;
if (entry) scenarios.splice(2, 0, [`GET /assets/${entry.slice(0, 12)}…`, () => call(`/assets/${entry}`)]);

scenarios.push([`GET /api/nope-xxx (404)`, () => call(`/api/nope-${Math.random()}`)]);

let cookie = '';
try {
  cookie = await login();
} catch (error) {
  console.log(`登录失败，跳过鉴权场景：${error.message}`);
}

if (cookie) {
  scenarios.push(['GET /api/auth/me', () => call('/api/auth/me', { cookie })]);
  scenarios.push(['GET /api/decisions', () => call('/api/decisions', { cookie })]);
}

console.log(`目标 ${BASE.origin} · 每项 ${TOTAL} 次 · 并发 ${CONC}\n`);
let failures = 0;
for (const [label, fn] of scenarios) {
  const r = await runPool(TOTAL, CONC, fn);
  const bad = Object.entries(r.statuses)
    .filter(([code]) => Number(code) >= 500 || Number(code) === -1)
    .reduce((sum, [, n]) => sum + n, 0);
  failures += bad;
  console.log(
    `${label.padEnd(24)} rps=${r.rps.toFixed(0).padStart(5)}  p50=${r.p50.toFixed(1).padStart(6)}ms  ` +
      `p90=${r.p90.toFixed(1).padStart(6)}ms  p95=${r.p95.toFixed(1).padStart(6)}ms  p99=${r.p99.toFixed(1).padStart(6)}ms  ` +
      `max=${r.max.toFixed(1).padStart(7)}ms  状态=${JSON.stringify(r.statuses)}`
  );
}

agent.destroy();
console.log(`\n5xx/连接错误合计：${failures}`);
process.exit(failures > 0 ? 1 : 0);

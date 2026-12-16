/**
 * 定了 Dingle —— HTTP 服务入口（Node 22，零第三方依赖）
 * 同时提供 /api/* 与 dist 静态站点。
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

import {
  Router,
  SECURITY_HEADERS,
  HttpError,
  checkOrigin,
  makeContext,
  readJsonBody,
  sendError,
  serveStatic
} from './http.js';
import { userBySession } from './auth.js';
import { db, paths } from './db.js';
import { register as registerAuth } from './routes/auth.js';
import { register as registerSpaces } from './routes/spaces.js';
import { register as registerDecisions } from './routes/decisions.js';
import { register as registerSplits } from './routes/splits.js';
import { register as registerSchedules } from './routes/schedules.js';
import { register as registerInsights } from './routes/insights.js';
import { register as registerMe } from './routes/me.js';

const here = dirname(fileURLToPath(import.meta.url));
const DIST = resolve(here, '..', 'dist');
const PORT = Number(process.env.PORT) || 8787;
const HOST = process.env.HOST || '0.0.0.0';

/** 版本号从 package.json 读取一次；读取 / 解析失败回落 0.0.0 */
function readVersion() {
  try {
    const pkg = JSON.parse(readFileSync(resolve(here, '..', 'package.json'), 'utf8'));
    return typeof pkg.version === 'string' && pkg.version ? pkg.version : '0.0.0';
  } catch {
    return '0.0.0';
  }
}
const VERSION = readVersion();
const START = Date.now();

const router = new Router();
registerAuth(router);
registerSpaces(router);
registerDecisions(router);
registerSplits(router);
registerSchedules(router);
registerInsights(router);
registerMe(router);

router.get('/api/health', (ctx) => {
  let dbState = 'ok';
  try {
    db.prepare('SELECT 1 AS x').get();
  } catch {
    dbState = 'error';
  }
  ctx.json(200, {
    ok: dbState === 'ok',
    version: VERSION,
    uptime: Math.round((Date.now() - START) / 1000),
    db: dbState
  });
});

router.get('/api/meta', (ctx) => {
  ctx.json(200, {
    product: '定了 Dingle',
    version: VERSION,
    time: new Date().toISOString()
  });
});

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const SLOW_REQUEST_MS = 1000;

const server = createServer(async (req, res) => {
  const ctx = makeContext(req, res);
  const reqId = randomUUID().replace(/-/g, '').slice(0, 10);
  const startedAt = Date.now();
  res.setHeader('X-Request-Id', reqId);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  res.setHeader('X-Powered-By', 'dingle');

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { Allow: 'GET,POST,PUT,PATCH,DELETE,OPTIONS' });
    res.end();
    return;
  }

  const isApi = ctx.pathname === '/api' || ctx.pathname.startsWith('/api/');

  try {
    if (isApi) {
      if (WRITE_METHODS.has(req.method)) {
        if (!checkOrigin(req)) throw new HttpError(403, 'FORBIDDEN', '跨站请求被拒绝');
      }
      ctx.user = userBySession(ctx.cookies.dg_sid);
      if (WRITE_METHODS.has(req.method) && req.method !== 'DELETE') {
        ctx.body = await readJsonBody(req);
      } else {
        ctx.body = {};
      }
      const matched = router.match(req.method, ctx.pathname);
      if (!matched) {
        const methodExists = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].some((m) =>
          router.match(m, ctx.pathname)
        );
        throw methodExists
          ? new HttpError(405, 'METHOD_NOT_ALLOWED', '请求方法不被支持')
          : new HttpError(404, 'NOT_FOUND', '接口不存在');
      }
      ctx.params = matched.params;
      await matched.handler(ctx);
      if (!ctx.sent) ctx.json(200, { ok: true });
      return;
    }

    // 静态资源
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (serveStatic(req, res, DIST, ctx.pathname)) return;
      // SPA 回退
      const indexFile = resolve(DIST, 'index.html');
      if (existsSync(indexFile)) {
        if (serveStatic(req, res, DIST, '/index.html')) return;
      }
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('前端还没构建。请先运行 npm run build，或用 npm run dev 启动开发服务器。');
      return;
    }

    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end();
  } catch (err) {
    sendError(res, err);
  } finally {
    const ms = Date.now() - startedAt;
    const status = res.statusCode || 500;
    const line = `${reqId} ${req.method} ${ctx.pathname} ${status} ${ms}ms ip=${ctx.ip}`;
    if (ms >= SLOW_REQUEST_MS) console.warn(`[slow] ${line}`);
    else console.log(`[access] ${line}`);
  }
});

server.headersTimeout = 30_000;
server.requestTimeout = 60_000;

/**
 * 数据库存取性能自检。
 *
 * SQLite 每条语句的耗时强依赖底层文件系统：本地盘上一次 COUNT(*) 约 0.003ms，
 * 放在网络文件系统（NFS / SMB / 各类虚拟盘）上做 WAL，一次要 1.4ms 以上，
 * 单条语句慢 400 倍，列表接口会从 1ms 涨到 35ms。这不是代码问题，是部署位置问题，
 * 所以启动时实测一次并明确报出来，避免线上被误判成"后端写得慢"。
 */
function measureDbLatency(samples = 30) {
  const statement = db.prepare('SELECT 1 AS x');
  for (let i = 0; i < 5; i += 1) statement.get();
  const startedAt = process.hrtime.bigint();
  for (let i = 0; i < samples; i += 1) statement.get();
  return Number(process.hrtime.bigint() - startedAt) / 1e6 / samples;
}

server.listen(PORT, HOST, () => {
  const shown = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log('');
  console.log('  定了 Dingle 已启动');
  console.log(`  → http://${shown}:${PORT}`);
  console.log(`  → 数据库: ${paths.DB_PATH}`);
  console.log(`  → 静态目录: ${DIST}`);

  const perQueryMs = measureDbLatency();
  if (perQueryMs > 0.5) {
    console.warn(
      `  ! 数据库目录疑似网络文件系统：单条语句 ${perQueryMs.toFixed(2)}ms（本地盘通常 < 0.01ms）。\n` +
        '    请把 DINGLE_DB 指向本机磁盘目录，否则接口延迟会被放大数十倍。'
    );
  } else {
    console.log(`  → 存储自检: 单条语句 ${perQueryMs.toFixed(4)}ms`);
  }
  console.log('');
});

function shutdown(signal) {
  console.log(`\n收到 ${signal}，正在关闭…`);
  server.close(() => {
    try {
      db.close();
    } catch {
      /* noop */
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

export { server, router };

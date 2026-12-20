/**
 * 定了 Dingle —— HTTP 服务入口（Node 22，零第三方依赖）
 * 同时提供 /api/* 与 dist 静态站点。
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

import {
  Router,
  SECURITY_HEADERS,
  HttpError,
  buildRobots,
  buildSitemap,
  checkOrigin,
  injectIndexHtml,
  isKnownClientRoute,
  makeContext,
  readJsonBody,
  resolveOrigin,
  sendError,
  serveStatic
} from './http.js';
import { userBySession } from './auth.js';
import { db, paths, probeDatabase, pruneExpiredEvents } from './db.js';
import { register as registerAuth } from './routes/auth.js';
import { register as registerSpaces } from './routes/spaces.js';
import { register as registerDecisions } from './routes/decisions.js';
import { register as registerSplits } from './routes/splits.js';
import { register as registerSchedules } from './routes/schedules.js';
import { register as registerInsights } from './routes/insights.js';
import { register as registerMe } from './routes/me.js';

const here = dirname(fileURLToPath(import.meta.url));
// 默认读取仓库根目录 dist/；可通过 DINGLE_DIST 指向自定义静态目录（测试用临时目录隔离构建产物）。
const DIST = process.env.DINGLE_DIST ? resolve(process.env.DINGLE_DIST) : resolve(here, '..', 'dist');
const PORT = Number(process.env.PORT) || 8787;
const HOST = process.env.HOST || '0.0.0.0';

// 审计事件保留天数；非整数或 <=0 时回退默认 180 天。
const EVENT_RETENTION_DAYS = (() => {
  const n = Number(process.env.DINGLE_EVENT_RETENTION_DAYS);
  return Number.isInteger(n) && n > 0 ? n : 180;
})();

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
  const dbState = probeDatabase();
  ctx.json(dbState === 'ok' ? 200 : 503, {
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
// 慢请求阈值 1000ms，超出以 warn 记录。
const SLOW_REQUEST_MS = 1000;

const server = createServer(async (req, res) => {
  const ctx = makeContext(req, res);
  const reqId = randomUUID().replace(/-/g, '').slice(0, 10);
  const startedAt = Date.now();
  res.setHeader('X-Request-Id', reqId);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);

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

    // 静态资源与 SPA 回退
    if (req.method === 'GET' || req.method === 'HEAD') {
      const origin = resolveOrigin(req);
      if (ctx.pathname === '/robots.txt') {
        ctx.text(200, buildRobots(origin), 'text/plain; charset=utf-8');
        return;
      }
      if (ctx.pathname === '/sitemap.xml') {
        ctx.text(200, buildSitemap(origin), 'application/xml; charset=utf-8');
        return;
      }
      // index.html 走注入分支，避免跳过 canonical / 绝对地址改写。
      if (
        ctx.pathname !== '/' &&
        ctx.pathname !== '/index.html' &&
        serveStatic(req, res, DIST, ctx.pathname)
      ) {
        return;
      }

      const known = isKnownClientRoute(ctx.pathname);
      const hasExt = extname(ctx.pathname) !== '';

      // 带扩展名的路径属于静态资源；文件缺失时返回静态 404，不回退到 SPA 首页。
      if (hasExt) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }

      const indexFile = resolve(DIST, 'index.html');
      if (!existsSync(indexFile)) {
        res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('前端还没构建。请先运行 npm run build，或用 npm run dev 启动开发服务器。');
        return;
      }
      const html = readFileSync(indexFile, 'utf8');
      const body = Buffer.from(injectIndexHtml(html, origin, ctx.pathname), 'utf8');
      const headers = {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache'
      };
      if (!known || hasExt) {
        headers['X-Robots-Tag'] = 'noindex';
        res.writeHead(404, headers);
      } else {
        res.writeHead(200, headers);
      }
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }

    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end();
  } catch (err) {
    sendError(res, err);
  } finally {
    const ms = Date.now() - startedAt;
    const status = res.statusCode || 500;
    const line = `${reqId} ${req.method} ${ctx.logPath} ${status} ${ms}ms ip=${ctx.ip}`;
    if (ms >= SLOW_REQUEST_MS) console.warn(`[slow] ${line}`);
    else console.log(`[access] ${line}`);
  }
});

server.headersTimeout = 30_000;
server.requestTimeout = 60_000;

/**
 * 启动时采样单条语句耗时，识别数据库位于网络文件系统导致的高延迟。
 * 单条语句耗时超过阈值（0.5ms）时告警，提示将 DINGLE_DB 指向本机磁盘目录。
 * @param {number} samples 延迟采样条数
 * @returns {number} 单条语句平均耗时（毫秒）
 */
function measureDbLatency(samples = 30) {
  const statement = db.prepare('SELECT 1 AS x');
  for (let i = 0; i < 5; i += 1) statement.get();
  const startedAt = process.hrtime.bigint();
  for (let i = 0; i < samples; i += 1) statement.get();
  return Number(process.hrtime.bigint() - startedAt) / 1e6 / samples;
}

const DB_LATENCY_WARN_MS = 0.5;

server.listen(PORT, HOST, () => {
  const shown = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log('');
  console.log('  定了 Dingle 已启动');
  console.log(`  → http://${shown}:${PORT}`);
  console.log(`  → 数据库: ${paths.DB_PATH}`);
  console.log(`  → 静态目录: ${DIST}`);

  // 启动时清理超过保留期的审计事件；此后每日定时清理，定时器不阻止进程退出。
  pruneExpiredEvents(EVENT_RETENTION_DAYS);
  setInterval(() => pruneExpiredEvents(EVENT_RETENTION_DAYS), 86_400_000).unref();

  const perQueryMs = measureDbLatency();
  if (perQueryMs > DB_LATENCY_WARN_MS) {
    console.warn(
      `  ! 数据库目录疑似网络文件系统：单条语句 ${perQueryMs.toFixed(2)}ms。\n` +
        '    请把 DINGLE_DB 指向本机磁盘目录，避免接口延迟被文件系统放大。'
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

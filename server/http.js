/**
 * 极简 HTTP 框架：路由、body 解析、Cookie、静态资源、安全头、限流。
 * 零第三方依赖。
 */
import { statSync, readFileSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const bad = (msg, details) => new HttpError(400, 'BAD_REQUEST', msg, details);
export const unauthorized = (msg = '请先登录') => new HttpError(401, 'UNAUTHORIZED', msg);
export const forbidden = (msg = '没有权限') => new HttpError(403, 'FORBIDDEN', msg);
export const notFound = (msg = '找不到内容') => new HttpError(404, 'NOT_FOUND', msg);
export const conflict = (msg, details) => new HttpError(409, 'CONFLICT', msg, details);
export const gone = (msg) => new HttpError(410, 'GONE', msg);
export const invalidState = (msg) => new HttpError(422, 'INVALID_STATE', msg);

/* ------------------------------- Cookie ------------------------------- */

export function parseCookies(header = '') {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (!k) continue;
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function serializeCookie(name, value, opts = {}) {
  const bits = [`${name}=${encodeURIComponent(value)}`];
  bits.push(`Path=${opts.path || '/'}`);
  if (opts.maxAge != null) bits.push(`Max-Age=${Math.floor(opts.maxAge)}`);
  if (opts.expires) bits.push(`Expires=${opts.expires.toUTCString()}`);
  bits.push(`SameSite=${opts.sameSite || 'Lax'}`);
  if (opts.httpOnly !== false) bits.push('HttpOnly');
  if (opts.secure) bits.push('Secure');
  return bits.join('; ');
}

/* ------------------------------- 限流 ------------------------------- */

const buckets = new Map();

export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  let rec = buckets.get(key);
  if (!rec || rec.reset < now) {
    rec = { count: 0, reset: now + windowMs };
    buckets.set(key, rec);
  }
  rec.count += 1;
  // 超过阈值时顺带清扫所有已过期桶，避免低流量下陈旧条目常驻内存
  if (buckets.size > 1000) {
    for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
  }
  return rec.count <= limit;
}

/** 递归剥离原型污染危险键，并限制数组长度与嵌套深度 */
function sanitize(value, depth = 0) {
  if (value === null || typeof value !== 'object') return value;
  if (depth > 8) throw bad('请求结构嵌套过深');
  if (Array.isArray(value)) {
    if (value.length > 5000) throw bad('数组长度超出限制');
    for (let i = 0; i < value.length; i += 1) value[i] = sanitize(value[i], depth + 1);
    return value;
  }
  for (const key of Object.keys(value)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      delete value[key];
      continue;
    }
    value[key] = sanitize(value[key], depth + 1);
  }
  return value;
}

/* ------------------------------- 路由器 ------------------------------- */

function compile(pattern) {
  if (pattern instanceof RegExp) return pattern;
  const names = [];
  const src = pattern
    .replace(/\/$/, '')
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/:([A-Za-z0-9_]+)/g, (_, n) => {
      names.push(n);
      return '([^/]+)';
    });
  return { re: new RegExp(`^${src || '/'}/?$`), names };
}

export class Router {
  constructor() {
    this.routes = [];
  }
  add(method, pattern, handler) {
    this.routes.push({ method, ...compile(pattern), handler });
    return this;
  }
  get(p, h) {
    return this.add('GET', p, h);
  }
  post(p, h) {
    return this.add('POST', p, h);
  }
  put(p, h) {
    return this.add('PUT', p, h);
  }
  patch(p, h) {
    return this.add('PATCH', p, h);
  }
  del(p, h) {
    return this.add('DELETE', p, h);
  }
  match(method, pathname) {
    for (const r of this.routes) {
      if (r.method !== method) continue;
      if (r.re instanceof RegExp && r.names) {
        const m = r.re.exec(pathname);
        if (m) {
          const params = {};
          r.names.forEach((n, i) => (params[n] = decodeURIComponent(m[i + 1])));
          return { handler: r.handler, params };
        }
      } else if (r.re instanceof RegExp) {
        const m = r.re.exec(pathname);
        if (m) return { handler: r.handler, params: { 0: m[0] } };
      }
    }
    return null;
  }
}

/* ------------------------------- 工具 ------------------------------- */

export async function readJsonBody(req, limit = 512 * 1024) {
  const type = req.headers['content-type'] || '';
  if (!type.includes('application/json')) {
    if (req.headers['content-length'] === '0') return {};
    // 允许无 content-type 的空体
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, 'PAYLOAD_TOO_LARGE', '请求体过大');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw bad('请求体必须是 JSON 对象');
    }
    return sanitize(parsed);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw bad(`请求体不是合法 JSON：${err?.message || '无法解析'}`);
  }
}

function clientIp(req) {
  // 只有显式配置了可信代理时才采信 X-Forwarded-For，否则按直连地址计数，
  // 避免攻击者伪造该头绕过按 IP 的限流。
  if (process.env.DINGLE_TRUST_PROXY === '1') {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'local';
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.map': 'application/json; charset=utf-8'
};

const GZIP_EXT = new Set(['.js', '.css', '.html', '.svg', '.json', '.txt']);

/**
 * 静态资源内存缓存。
 *
 * 旧实现每个请求都要 existsSync + statSync（两次以上同步系统调用），命中 gzip 再读盘。
 * 构建产物只有几十个文件、合计不到 1MB，没有理由每次都问文件系统：
 * 部署在本地盘时多次 stat 只是浪费，落到网络文件系统上一次 stat 就要十几毫秒，
 * 压测里首页 p50 因此到 41ms。这里改为常驻内存：
 *   - /assets/* 文件名带内容哈希，内容不变，首次读盘后不再 stat；
 *   - 其他文件（index.html、favicon 等）保留 mtime 校验，但 3 秒内复用上次结论，
 *     重新构建后最多 3 秒生效，避免把 stat 打到每个请求上。
 */
const staticCache = new Map(); // file -> { mtimeMs, size, type, etag, raw, gzip, checkedAt }
const STATIC_CACHE_MAX_BYTES = 24 * 1024 * 1024;
const STATIC_STAT_TTL_MS = 3000;
let staticCacheBytes = 0;

function rememberStatic(file, stat) {
  const raw = readFileSync(file);
  const ext = extname(file).toLowerCase();
  const entry = {
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    type: MIME[ext] || 'application/octet-stream',
    etag: `W/"${stat.size.toString(16)}-${stat.mtimeMs.toString(36)}"`,
    raw,
    gzip: GZIP_EXT.has(ext) && raw.length > 1024 ? gzipSync(raw, { level: 6 }) : null,
    checkedAt: Date.now()
  };
  const previous = staticCache.get(file);
  if (previous) staticCacheBytes -= previous.raw.length + (previous.gzip?.length ?? 0);
  staticCache.set(file, entry);
  staticCacheBytes += raw.length + (entry.gzip?.length ?? 0);

  // 超出预算时按插入顺序淘汰，直到回到预算内
  for (const [key, value] of staticCache) {
    if (staticCacheBytes <= STATIC_CACHE_MAX_BYTES || key === file) break;
    staticCacheBytes -= value.raw.length + (value.gzip?.length ?? 0);
    staticCache.delete(key);
  }
  return entry;
}

export function serveStatic(req, res, rootDir, pathname) {
  let rel = pathname;
  if (rel === '/' || rel === '') rel = '/index.html';
  const safe = normalize(rel).replace(/^(\.\.[/\\])+/, '');
  const file = resolve(join(rootDir, safe));
  const rootWithSep = rootDir.endsWith(sep) ? rootDir : rootDir + sep;
  if (file !== rootDir && !file.startsWith(rootWithSep)) return false;
  // 不服务隐藏文件（.env、.git 等）
  const base = file.slice(rootDir.length).split(sep).pop() || '';
  if (base.startsWith('.')) return false;

  const immutable = rel.startsWith('/assets/');
  let entry = staticCache.get(file);
  const stale = !entry || (!immutable && Date.now() - entry.checkedAt > STATIC_STAT_TTL_MS);

  if (stale) {
    let stat;
    try {
      stat = statSync(file);
    } catch {
      return false;
    }
    if (!stat.isFile()) return false;
    if (entry && entry.mtimeMs === stat.mtimeMs && entry.size === stat.size) {
      entry.checkedAt = Date.now();
    } else {
      try {
        entry = rememberStatic(file, stat);
      } catch {
        return false;
      }
    }
  }

  const headers = {
    'Content-Type': entry.type,
    ETag: entry.etag,
    'Last-Modified': new Date(entry.mtimeMs).toUTCString(),
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache'
  };

  if (req.headers['if-none-match'] === entry.etag) {
    res.writeHead(304, headers);
    res.end();
    return true;
  }

  const acceptsGzip = String(req.headers['accept-encoding'] || '').includes('gzip');
  if (acceptsGzip && entry.gzip) {
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = entry.gzip.length;
    headers.Vary = 'Accept-Encoding';
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : entry.gzip);
    return true;
  }

  headers['Content-Length'] = entry.raw.length;
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : entry.raw);
  return true;
}

export const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
};

export function makeContext(req, res, extra) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const cookies = parseCookies(req.headers.cookie || '');
  const query = Object.fromEntries(url.searchParams.entries());
  const ctx = {
    req,
    res,
    url,
    pathname: decodeURIComponent(url.pathname),
    query,
    cookies,
    params: {},
    ip: clientIp(req),
    user: null,
    guestKey: cookies.dg_gid || null,
    body: {},
    sent: false,
    set(name, value) {
      res.setHeader(name, value);
    },
    setCookie(name, value, opts) {
      const prev = res.getHeader('Set-Cookie');
      const cookie = serializeCookie(name, value, opts);
      res.setHeader('Set-Cookie', prev ? [].concat(prev, cookie) : cookie);
    },
    clearCookie(name) {
      ctx.setCookie(name, '', { maxAge: 0 });
    },
    json(status, obj) {
      const payload = Buffer.from(JSON.stringify(obj), 'utf8');
      ctx.sent = true;
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': payload.length,
        'Cache-Control': 'no-store'
      });
      res.end(req.method === 'HEAD' ? undefined : payload);
    },
    text(status, str, type = 'text/plain; charset=utf-8') {
      const payload = Buffer.from(str, 'utf8');
      ctx.sent = true;
      res.writeHead(status, { 'Content-Type': type, 'Content-Length': payload.length });
      res.end(payload);
    },
    empty(status = 204) {
      ctx.sent = true;
      res.writeHead(status);
      res.end();
    },
    redirect(location, status = 302) {
      ctx.sent = true;
      res.writeHead(status, { Location: location });
      res.end();
    },
    ...extra
  };
  return ctx;
}

export function checkOrigin(req) {
  const host = req.headers.host;
  const origin = req.headers.origin;
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  // 旧浏览器/表单不带 Origin 时，退回 Referer 校验
  const referer = req.headers.referer;
  if (referer) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }
  // 两个头都缺失：判定为非浏览器客户端（curl / 脚本 / 原生 App），放行。
  // 浏览器发起的写请求一定会带 Origin（现代浏览器）或 Referer。
  return true;
}

export function sendError(res, err) {
  const status = err instanceof HttpError ? err.status : 500;
  const code = err instanceof HttpError ? err.code : 'INTERNAL';
  const message = err instanceof HttpError ? err.message : '服务器开了个小差，请稍后再试';
  const body = { error: { code, message } };
  if (err instanceof HttpError && err.details) body.error.details = err.details;
  if (!(err instanceof HttpError)) {
    console.error('[server] unhandled:', err?.stack || err);
  }
  if (res.headersSent) {
    try {
      res.end();
    } catch {
      /* noop */
    }
    return;
  }
  const payload = Buffer.from(JSON.stringify(body), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': payload.length,
    'Cache-Control': 'no-store'
  });
  res.end(payload);
}

export const rootDir = resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

/**
 * 安全解析 JSON：历史脏数据（损坏行）不得拖垮列表 / 详情 / 概览 / 洞察接口。
 * 解析失败回退到 fallback，由调用方决定跳过还是给默认值。
 */
export function safeJsonParse(text, fallback = null) {
  if (typeof text !== 'string' || text === '') return fallback;
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

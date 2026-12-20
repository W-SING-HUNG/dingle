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

/* --------------------------- 文本输入清洗 --------------------------- */

// 需剔除的 C0 控制字符与 DEL；制表符、换行、回车按字段语义另行归一化。
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

/**
 * 清洗单个文本字段：剔除控制字符，归一化空白。
 * @param {unknown} value 原始输入
 * @param {{ multiline?: boolean }} [opts] multiline 为 true 时保留换行（\r\n 归一为 \n），
 *   用于描述类多行字段；单行字段把 \r \n \t 归一为空格并折叠连续空白。
 * @returns {string} 清洗后的字符串
 */
export function cleanText(value, { multiline = false } = {}) {
  let text = value == null ? '' : String(value);
  text = text.replace(CONTROL_CHARS, '');
  if (multiline) {
    return text.replace(/\r\n?/g, '\n');
  }
  return text.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ');
}

/**
 * 递归清洗对象 / 数组中的全部字符串值；数字、布尔、null 与对象结构保持不变。
 * @param {unknown} value 原始输入
 * @param {{ multiline?: boolean }} [opts] 透传 cleanText 的字段策略
 * @returns {unknown} 清洗后的副本
 */
export function cleanDeep(value, opts) {
  if (Array.isArray(value)) return value.map((item) => cleanDeep(item, opts));
  if (value !== null && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = cleanDeep(v, opts);
    return out;
  }
  return typeof value === 'string' ? cleanText(value, opts) : value;
}

/* ------------------------------- Cookie ------------------------------- */

/**
 * 解析 Cookie 请求头为键值对象；非法百分号编码保留原始值。
 * @param {string} [header] Cookie 请求头原文
 * @returns {Record<string, string>} 解码后的 Cookie 键值
 */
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

/**
 * 序列化 Set-Cookie 头；默认 Path=/、SameSite=Lax、HttpOnly，按选项追加 Max-Age / Expires / Secure。
 * @param {string} name Cookie 名
 * @param {string} value Cookie 值
 * @param {{ path?: string, maxAge?: number, expires?: Date, sameSite?: string, httpOnly?: boolean, secure?: boolean }} [opts] 属性选项
 * @returns {string} Set-Cookie 头值
 */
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

// 桶数量超过该阈值时顺带清扫已过期条目，防止低流量下陈旧桶常驻内存。
const BUCKET_SWEEP_LIMIT = 1000;

/**
 * 滑动窗口限流。
 * @param {string} key 限流身份键（场景 + IP / 用户 ID）
 * @param {number} limit 窗口内允许的请求次数
 * @param {number} windowMs 窗口时长（毫秒）
 * @returns {boolean} true 放行；false 超出窗口额度
 */
export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  let rec = buckets.get(key);
  if (!rec || rec.reset < now) {
    rec = { count: 0, reset: now + windowMs };
    buckets.set(key, rec);
  }
  rec.count += 1;
  if (buckets.size > BUCKET_SWEEP_LIMIT) {
    for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
  }
  return rec.count <= limit;
}

/** 清空限流桶，用于测试用例之间的额度隔离。 */
export function resetRateLimit() {
  buckets.clear();
}

/** 递归剥离原型污染危险键，并限制数组长度与嵌套深度 */
function sanitize(value, depth = 0) {
  if (value === null || typeof value !== 'object') return value;
  // 嵌套深度上限 8，超出判为恶意结构。
  if (depth > 8) throw bad('请求结构嵌套过深');
  if (Array.isArray(value)) {
    // 数组长度上限 5000，超出拒绝解析。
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
  const type = String(req.headers['content-type'] || '').toLowerCase();
  const looksJson = !type || type.includes('application/json') || type.includes('+json');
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
  // 带了非 JSON 的 Content-Type 且请求体非空：拒绝媒体类型；无 Content-Type 时按 JSON 解析，兼容 curl 等客户端。
  if (!looksJson) {
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', '请求体需为 application/json');
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw bad('请求体必须是 JSON 对象');
    }
    return sanitize(parsed);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw bad('请求体不是合法 JSON');
  }
}

function clientIp(req) {
  // 只有显式配置了可信代理时才采信 X-Forwarded-For，否则按直连地址计数，
  // 避免攻击者伪造该头绕过按 IP 的限流。
  if (process.env.DINGLE_TRUST_PROXY === '1') {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd) {
      const first = cleanText(fwd.split(',')[0]).trim().slice(0, 64);
      if (first) return first;
    }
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

// JSON 载荷超过该阈值且客户端接受 gzip 时压缩；小于 1KB 的资源不压缩，避免压缩收益小于开销。
const JSON_GZIP_MIN_BYTES = 1024;

/**
 * 静态资源内存缓存。
 *
 * 缓存条目含字节内容、MIME 类型、ETag、预压缩 gzip 副本与最近校验时间：
 *   - /assets/* 文件名带内容哈希，首次读盘后直接复用，跳过 stat；
 *   - 其他文件（index.html、favicon 等）按 mtime 校验，STATIC_STAT_TTL_MS 内复用上次结论，
 *     重新构建后在该窗口内生效；
 *   - 缓存总量超出 STATIC_CACHE_MAX_BYTES 时按插入顺序淘汰最旧条目。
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

/**
 * 从 rootDir 提供静态文件；路径归一化后须落在 rootDir 内，带指纹资源启用强缓存，响应支持 LRU 缓存与 gzip。
 * @param {import('node:http').IncomingMessage} req 请求
 * @param {import('node:http').ServerResponse} res 响应
 * @param {string} rootDir 静态根目录绝对路径
 * @param {string} pathname 已解码的请求路径
 * @returns {boolean} 已处理并写出响应时为 true
 */
export function serveStatic(req, res, rootDir, pathname) {
  let rel = pathname;
  if (rel === '/' || rel === '') rel = '/index.html';
  const safe = normalize(rel).replace(/^(\.\.[/\\])+/, '');
  const file = resolve(join(rootDir, safe));
  const rootWithSep = rootDir.endsWith(sep) ? rootDir : rootDir + sep;
  if (file !== rootDir && !file.startsWith(rootWithSep)) return false;
  // 不服务隐藏文件或隐藏目录内的文件（.env、.git 等）：任一路径段以点开头即拒绝
  const segments = file.slice(rootDir.length).split(sep).filter(Boolean);
  if (segments.some((seg) => seg.startsWith('.'))) return false;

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
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()'
};

/** 剔除日志路径中的控制字符，防止经编码路径注入伪造日志行。 */
export function sanitizeLogPath(pathname = '') {
  // eslint-disable-next-line no-control-regex
  return String(pathname).replace(/[\x00-\x1F\x7F]/g, '?');
}

/* --------------------------- 站点地址与前端路由 --------------------------- */

const KNOWN_STATIC_ROUTES = [
  '/pricing',
  '/insights',
  '/privacy',
  '/terms',
  '/data-and-cookies',
  '/login',
  '/register',
  '/app',
  '/me',
  '/new',
  '/verify',
  '/split',
  '/schedule'
];

const KNOWN_PARAM_ROUTES = [
  /^\/space\/[A-Za-z0-9_-]+$/,
  /^\/d\/[A-Za-z0-9_-]+$/,
  /^\/d\/[A-Za-z0-9_-]+\/result$/,
  /^\/split\/[A-Za-z0-9_-]+$/,
  /^\/schedule\/[A-Za-z0-9_-]+$/,
  /^\/join\/[A-Za-z0-9_-]+$/
];

/** 判断路径是否属于客户端已知路由；尾斜杠归一后匹配。 */
export function isKnownClientRoute(pathname) {
  const p = pathname.replace(/\/+$/, '') || '/';
  if (p === '/') return true;
  if (KNOWN_STATIC_ROUTES.includes(p)) return true;
  return KNOWN_PARAM_ROUTES.some((re) => re.test(p));
}

/** HTML 转义，用于 canonical / og:url 等注入内容。 */
export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 推导站点公开 origin：优先 DINGLE_PUBLIC_URL，否则按请求协议与 Host 推导；
 * Host 头不合法时回退 http://localhost。
 * @param {import('node:http').IncomingMessage} req
 * @returns {string}
 */
export function resolveOrigin(req) {
  const env = process.env.DINGLE_PUBLIC_URL;
  if (env && /^https?:\/\//.test(env)) return env.replace(/\/+$/, '');
  let proto = 'http';
  if (process.env.DINGLE_TRUST_PROXY === '1') {
    const raw = req.headers['x-forwarded-proto'];
    const p = (Array.isArray(raw) ? raw[0] : String(raw || '')).split(',')[0].trim().toLowerCase();
    if (p === 'https' || p === 'http') proto = p;
  } else if (req.socket?.encrypted) {
    proto = 'https';
  }
  const host = String(req.headers.host || '');
  if (!/^[A-Za-z0-9.:[\]-]+$/.test(host)) return 'http://localhost';
  return `${proto}://${host}`;
}

/** 生成 robots.txt 文本；Sitemap 地址使用绝对 origin。 */
export function buildRobots(origin) {
  return `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`;
}

/** 公开路由清单，用于 sitemap.xml。 */
export const PUBLIC_SITEMAP_ROUTES = [
  '/',
  '/pricing',
  '/insights',
  '/privacy',
  '/terms',
  '/data-and-cookies',
  '/login',
  '/register',
  '/verify'
];

/** 生成 sitemap.xml；URL 做 XML 转义。 */
export function buildSitemap(origin) {
  const urls = PUBLIC_SITEMAP_ROUTES.map(
    (route) => `  <url><loc>${escapeHtml(`${origin}${route}`)}</loc></url>`
  ).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** 路径名安全编码：保留斜杠，其余片段按 URI 编码。 */
function safePathname(pathname) {
  return pathname
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

/**
 * 向 index.html 注入绝对 canonical / og:url，并把相对 og、图标资源地址与 JSON-LD URL 改写为绝对地址。
 * 注入结果不落共享缓存，避免跨 origin 污染。
 * @param {string} html 原始 index.html
 * @param {string} origin 站点公开 origin
 * @param {string} pathname 请求路径
 * @returns {string} 注入后的 HTML
 */
export function injectIndexHtml(html, origin, pathname) {
  const canonical = `${origin}${safePathname(pathname)}`;
  const escaped = escapeHtml(canonical);
  let out = html.replace(
    /((?:content|href)=")\/([^"]+)(")/g,
    (m, pre, rel, post) => `${pre}${origin}/${rel}${post}`
  );
  // JSON-LD 内的 url / image / logo 为相对路径，静态模板阶段无法预知站点 origin，注入时统一转为绝对地址。
  out = out.replace(
    /("(?:url|image|logo)":\s*")\/([^"]*)(")/g,
    (m, pre, rel, post) => `${pre}${origin}/${rel}${post}`
  );
  const ogUrlTag = `  <meta property="og:url" content="${escaped}" />`;
  if (/property="og:url"/.test(out)) {
    out = out.replace(/<meta property="og:url"[^>]*>/i, ogUrlTag.trim());
  } else {
    out = out.replace(/<\/head>/i, `${ogUrlTag}\n</head>`);
  }
  const canonicalTag = `  <link rel="canonical" href="${escaped}" />`;
  if (/rel="canonical"/.test(out)) {
    out = out.replace(/<link rel="canonical"[^>]*>/i, canonicalTag.trim());
  } else {
    out = out.replace(/<\/head>/i, `${canonicalTag}\n</head>`);
  }
  return out;
}

/**
 * 构造路由上下文：解析 URL、查询串、Cookie、解码路径，并挂载 json / 文本响应辅助方法。
 * @param {import('node:http').IncomingMessage} req 请求
 * @param {import('node:http').ServerResponse} res 响应
 * @param {Record<string, unknown>} [extra] 追加到上下文的字段
 * @returns {object} 路由上下文
 */
export function makeContext(req, res, extra) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const cookies = parseCookies(req.headers.cookie || '');
  const query = Object.fromEntries(url.searchParams.entries());
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    // 非法百分号序列回退为原始编码路径，路由匹配不崩溃。
    decodedPath = url.pathname;
  }
  const ctx = {
    req,
    res,
    url,
    pathname: decodedPath,
    logPath: sanitizeLogPath(url.pathname),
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
      const headers = {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      };
      const acceptGzip = String(req.headers['accept-encoding'] || '').includes('gzip');
      if (payload.length > JSON_GZIP_MIN_BYTES && acceptGzip && req.method !== 'HEAD') {
        const gzipped = gzipSync(payload, { level: 6 });
        headers['Content-Encoding'] = 'gzip';
        headers['Vary'] = 'Accept-Encoding';
        headers['Content-Length'] = gzipped.length;
        res.writeHead(status, headers);
        res.end(gzipped);
      } else {
        headers['Content-Length'] = payload.length;
        res.writeHead(status, headers);
        res.end(req.method === 'HEAD' ? undefined : payload);
      }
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

/**
 * 校验写请求来源：优先比对 Origin 与 Host，缺失时退回 Referer；两者均缺失时放行非浏览器客户端。
 * @param {import('node:http').IncomingMessage} req 请求
 * @returns {boolean} 来源合法时为 true
 */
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
  // 不带 Origin 时退回 Referer 校验。
  const referer = req.headers.referer;
  if (referer) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }
  // 两个头都缺失时判定为非浏览器客户端（curl / 脚本 / 原生 App）并放行：
  // 现代浏览器写请求必带 Origin，不发送 Origin 的浏览器至少带 Referer；SameSite=Lax 使跨站 POST 不携带 Cookie，残余风险低。
  return true;
}

/**
 * 写出错误响应：HttpError 保留状态码、错误码与可公开详情，其余错误统一记录日志并返回 500 通用文案。
 * @param {import('node:http').ServerResponse} res 响应
 * @param {unknown} err 捕获的错误
 */
export function sendError(res, err) {
  const status = err instanceof HttpError ? err.status : 500;
  const code = err instanceof HttpError ? err.code : 'INTERNAL';
  const message = err instanceof HttpError ? err.message : '服务暂时不可用，请稍后重试';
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

/**
 * 安全解析 JSON：损坏的 JSON 文本回退 fallback，由调用方决定跳过或使用默认值，
 * 不拖垮列表 / 详情 / 概览 / 洞察接口。
 */
export function safeJsonParse(text, fallback = null) {
  if (typeof text !== 'string' || text === '') return fallback;
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

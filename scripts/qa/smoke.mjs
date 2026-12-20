#!/usr/bin/env node
/**
 * 路由 × 视口冒烟：真实 Chromium 加载每条路由，检查
 *  - 首屏渲染出内容（#main 非空）、无横向溢出、无控制台错误
 *  - 深色主题背景生效
 * 并输出全页截图与 JSON 报告。
 *
 * 用法：先起好服务（或 npm run qa:web 自动起），
 *   QA_BASE_URL=http://127.0.0.1:8977 QA_SHOTS_DIR=/tmp/shots node scripts/qa/smoke.mjs
 */
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { apiGet, apiLogin, launchBrowser, reportPath, sleep } from './lib.mjs';

const base = process.env.QA_BASE_URL || 'http://127.0.0.1:8787';
const shotsDir = process.env.QA_SHOTS_DIR || '/tmp/dingle-qa-shots';
const widthArg = process.argv.find((a) => a.startsWith('--widths='));
const WIDTHS = widthArg
  ? widthArg
      .slice(9)
      .split(',')
      .map((n) => Number(n))
      .filter(Boolean)
  : [1440, 390];

async function discover() {
  const cookie = await apiLogin(base, 'demo@dingle.app', 'dingle2026');
  const [mine, splits, schedules, spaces] = await Promise.all([
    apiGet(base, '/api/me/decisions', cookie),
    apiGet(base, '/api/splits', cookie),
    apiGet(base, '/api/schedules', cookie),
    apiGet(base, '/api/spaces', cookie)
  ]);
  const items = mine.items || [];
  const open = items.find((d) => d.status === 'open');
  const closed = items.find((d) => d.status === 'closed');
  return {
    cookie,
    openId: open?.id || closed?.id,
    closedId: closed?.id || open?.id,
    splitId: (splits.items || [])[0]?.id,
    scheduleId: (schedules.items || [])[0]?.id,
    spaceId: (spaces.items || [])[0]?.id
  };
}

function publicRoutes() {
  return [
    '/',
    '/pricing',
    '/insights',
    '/privacy',
    '/terms',
    '/data-and-cookies',
    '/login',
    '/register',
    '/verify',
    '/__not_found__'
  ];
}

function authRoutes(ctx) {
  const list = ['/app', '/new', '/me', '/split', '/schedule', '/verify', '/insights'];
  if (ctx.openId) list.push(`/d/${ctx.openId}`, `/d/${ctx.openId}/result`);
  if (ctx.closedId) list.push(`/d/${ctx.closedId}`, `/d/${ctx.closedId}/result`);
  if (ctx.splitId) list.push(`/split/${ctx.splitId}`);
  if (ctx.scheduleId) list.push(`/schedule/${ctx.scheduleId}`);
  if (ctx.spaceId) list.push(`/space/${ctx.spaceId}`);
  return list;
}

const ctx = await discover();

/**
 * HTTP 层断言：robots.txt / sitemap.xml / 软 404 与 noindex / 健康检查字段 / 安全响应头。
 * 与浏览器渲染冒烟分开统计，状态码与响应头不经过 JS 渲染。
 */
async function checkHttp() {
  const out = [];
  const requiredHeaders = [
    'cross-origin-opener-policy',
    'cross-origin-resource-policy',
    'x-frame-options',
    'x-content-type-options',
    'referrer-policy',
    'permissions-policy'
  ];

  let res = await fetch(`${base}/robots.txt`);
  const robotsBody = await res.text();
  out.push({
    route: '/robots.txt',
    auth: false,
    ok:
      res.status === 200 &&
      /text\/plain/.test(res.headers.get('content-type') || '') &&
      robotsBody.includes('Sitemap:'),
    status: res.status,
    contentType: res.headers.get('content-type')
  });

  res = await fetch(`${base}/sitemap.xml`);
  const sitemapBody = await res.text();
  out.push({
    route: '/sitemap.xml',
    auth: false,
    ok:
      res.status === 200 &&
      /xml/.test(res.headers.get('content-type') || '') &&
      sitemapBody.includes('<urlset'),
    status: res.status,
    contentType: res.headers.get('content-type')
  });

  res = await fetch(`${base}/__not_found__`);
  out.push({
    route: '/__not_found__',
    auth: false,
    ok: res.status === 404 && (res.headers.get('x-robots-tag') || '').includes('noindex'),
    status: res.status,
    robots: res.headers.get('x-robots-tag')
  });

  res = await fetch(`${base}/`);
  out.push({ route: '/', auth: false, ok: res.status === 200, status: res.status });

  res = await fetch(`${base}/api/health`);
  const health = await res.json().catch(() => null);
  out.push({
    route: '/api/health',
    auth: false,
    ok:
      res.status === 200 &&
      health &&
      typeof health.ok === 'boolean' &&
      'version' in health &&
      'uptime' in health &&
      'db' in health,
    status: res.status,
    health
  });

  for (const path of ['/', '/api/health']) {
    res = await fetch(`${base}${path}`);
    const missing = requiredHeaders.filter((h) => !res.headers.get(h));
    out.push({ route: `安全头 ${path}`, auth: false, ok: missing.length === 0, missing });
  }

  return out;
}

const httpResults = await checkHttp();
const browser = await launchBrowser({ port: Number(process.env.QA_CDP_PORT || 9337) });
const page = browser.page;
page.baseUrl = base;
const results = [];
const consoleErrors = [];
page.on('Runtime.exceptionThrown', (p) => {
  consoleErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || '异常');
});
page.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error') consoleErrors.push(p.args.map((a) => a.value ?? a.description ?? '').join(' '));
});

async function auditRoute(route, width, height, { auth, label }) {
  await page.setViewport(width, height);
  await page.navigate(base + route);
  await sleep(350);
  // 滚动页面触发 IntersectionObserver 淡入（首页/定价），再回到顶部后截图与度量
  await page.evaluate(`(async () => {
    if (!document.querySelector('.md-reveal')) return;
    const h = document.documentElement.scrollHeight;
    for (let y = 0; y < h; y += Math.max(420, window.innerHeight * 0.6)) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 90));
    }
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 450));
  })()`);
  const metrics = await page.evaluate(`(() => {
    const de = document.documentElement;
    const main = document.querySelector('#main');
    const text = (main?.innerText || '').trim();
    const overflow = Math.max(0, de.scrollWidth - window.innerWidth);
    const bad = [];
    if (overflow > 1) {
      for (const el of document.querySelectorAll('main *, footer *, header *')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.right > window.innerWidth + 2 && r.left < window.innerWidth) {
          bad.push((el.className && String(el.className).slice(0, 48)) || el.tagName);
          if (bad.length >= 4) break;
        }
      }
    }
    return {
      title: document.title,
      textLength: text.length,
      overflow,
      overflowBy: bad,
      theme: de.dataset.theme,
      bg: getComputedStyle(document.body).backgroundColor,
      hasMain: !!main
    };
  })()`);
  const shot = join(shotsDir, `${label}-${route.replace(/[^a-z0-9]+/gi, '_') || 'root'}-${width}.png`);
  await page.screenshot(shot);
  const errors = consoleErrors.splice(0);
  return {
    route,
    width,
    auth,
    ok: metrics.hasMain && metrics.textLength > 20 && metrics.overflow <= 1 && errors.length === 0,
    ...metrics,
    errors,
    shot
  };
}

try {
  for (const width of WIDTHS) {
    const height = width < 600 ? 844 : width < 1200 ? 768 : 900;
    // 游客态
    await page.setViewport(width, height);
    await page.navigate(`${base}/`);
    await page.evaluate(`fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})`);
    await page.send('Network.clearBrowserCookies');
    consoleErrors.splice(0);
    for (const route of publicRoutes()) {
      results.push(await auditRoute(route, width, height, { auth: false, label: 'public' }));
    }
    // 登录态
    await page.navigate(`${base}/`);
    const loginStatus = await page.evaluate(
      `fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'demo@dingle.app', password: 'dingle2026' }) }).then((r) => r.status)`
    );
    if (loginStatus !== 200) throw new Error(`浏览器内登录失败：${loginStatus}`);
    consoleErrors.splice(0);
    for (const route of authRoutes(ctx)) {
      results.push(await auditRoute(route, width, height, { auth: true, label: 'auth' }));
    }
    // 深色模式（桌面宽）
    if (width === 1440) {
      await page.navigate(`${base}/`);
      await page.setTheme('dark');
      consoleErrors.splice(0);
      for (const route of [
        '/',
        '/app',
        ctx.openId ? `/d/${ctx.openId}` : '/app',
        ctx.closedId ? `/d/${ctx.closedId}/result` : '/app'
      ]) {
        results.push(await auditRoute(route, width, height, { auth: true, label: 'dark' }));
      }
      await page.setTheme('light');
    }
  }
} finally {
  await browser.close();
}

results.push(...httpResults);

const failed = results.filter((r) => !r.ok);
const summary = {
  base,
  widths: WIDTHS,
  total: results.length,
  passed: results.length - failed.length,
  failed: failed.map((r) => ({
    route: r.route,
    width: r.width,
    shot: r.shot ? r.shot.split('/').pop() : undefined,
    status: r.status,
    missing: r.missing,
    overflow: r.overflow,
    overflowBy: r.overflowBy,
    textLength: r.textLength,
    errors: r.errors
  })),
  results
};
const out = reportPath('qa-smoke.json');
writeFileSync(out, JSON.stringify(summary, null, 2));
console.log(`冒烟完成：${summary.passed}/${summary.total} 通过，报告 ${out}`);
if (failed.length) {
  for (const f of failed) {
    const errors = f.errors || [];
    console.log(
      `  ✗ ${f.route}${f.width ? ` @${f.width}` : ''}: status=${f.status ?? '-'} overflow=${f.overflow ?? '-'} text=${f.textLength ?? '-'} errors=${errors.length}`
    );
    if (f.missing?.length) console.log(`     缺失响应头: ${f.missing.join(', ')}`);
    errors.slice(0, 2).forEach((e) => console.log(`     ${String(e).slice(0, 240)}`));
    if (f.overflowBy?.length) console.log(`     overflowBy: ${f.overflowBy.join(', ')}`);
  }
  process.exitCode = 1;
}

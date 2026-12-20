#!/usr/bin/env node
/**
 * 可访问性扫描：用 axe-core（WCAG 2.2 A/AA 标签，兼容 2.0/2.1）在真实 Chromium 里跑每条主要路由。
 * 用法：QA_BASE_URL=http://127.0.0.1:8977 node scripts/qa/a11y.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { apiGet, apiLogin, launchBrowser, reportPath, sleep } from './lib.mjs';

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const base = process.env.QA_BASE_URL || 'http://127.0.0.1:8787';

const cookie = await apiLogin(base, 'demo@dingle.app', 'dingle2026');
const [mine, splits, schedules, spaces] = await Promise.all([
  apiGet(base, '/api/me/decisions', cookie),
  apiGet(base, '/api/splits', cookie),
  apiGet(base, '/api/schedules', cookie),
  apiGet(base, '/api/spaces', cookie)
]);
const items = mine.items || [];
const open = items.find((d) => d.status === 'open') || items[0];
const closed = items.find((d) => d.status === 'closed') || items[0];

const publicRoutes = [
  '/',
  '/pricing',
  '/insights',
  '/privacy',
  '/terms',
  '/login',
  '/register',
  '/__not_found__'
];
const authRoutes = [
  '/app',
  '/new',
  '/me',
  '/verify',
  open && `/d/${open.id}`,
  closed && `/d/${closed.id}/result`,
  splits.items?.[0] && `/split/${splits.items[0].id}`,
  schedules.items?.[0] && `/schedule/${schedules.items[0].id}`,
  spaces.items?.[0] && `/space/${spaces.items[0].id}`
].filter(Boolean);

const browser = await launchBrowser({ port: Number(process.env.QA_CDP_PORT || 9338) });
const page = browser.page;
page.baseUrl = base;
const rows = [];

async function scan(route, width, authed) {
  await page.setViewport(width, width < 600 ? 844 : 900);
  await page.navigate(base + route);
  await sleep(300);
  await page.evaluate(axeSource);
  const res = await page.evaluate(
    `axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22a','wcag22aa'] }, resultTypes: ['violations'] }).then(r => r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 4).map(n => ({ target: n.target.join(' '), summary: (n.failureSummary || '').split('\\n').slice(0, 2).join(' '), html: (n.html || '').slice(0, 220) })), count: v.nodes.length })))`
  );
  rows.push({ route, width, auth: authed, violations: res });
}

try {
  for (const width of [1440, 390]) {
    await page.setViewport(width, width < 600 ? 844 : 900);
    await page.navigate(`${base}/`);
    await page.evaluate(`fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})`);
    await page.send('Network.clearBrowserCookies');
    for (const route of publicRoutes) await scan(route, width, false);
    await page.navigate(`${base}/`);
    await page.evaluate(
      `fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'demo@dingle.app', password: 'dingle2026' }) })`
    );
    for (const route of authRoutes) await scan(route, width, true);
  }
} finally {
  await browser.close();
}

const byRule = {};
let total = 0;
for (const row of rows) {
  for (const v of row.violations) {
    total += v.count;
    byRule[v.id] = byRule[v.id] || { impact: v.impact, help: v.help, pages: [], count: 0 };
    byRule[v.id].count += v.count;
    byRule[v.id].pages.push(`${row.route}@${row.width}`);
  }
}
const summary = { base, scanned: rows.length, totalNodes: total, rules: byRule, rows };
const out = reportPath('qa-a11y.json');
writeFileSync(out, JSON.stringify(summary, null, 2));
console.log(
  `可访问性扫描：${summary.scanned} 个页面状态，违例节点 ${total}，规则 ${Object.keys(byRule).length}，报告 ${out}`
);
for (const [id, info] of Object.entries(byRule)) {
  console.log(
    `  - [${info.impact || 'n/a'}] ${id}: ${info.count} 处 — ${info.help}（${[...new Set(info.pages)].slice(0, 6).join(', ')}）`
  );
}
// 阻断门槛：serious / critical；moderate / minor 仅记录到扫描输出，不阻断验收。
const blocking = Object.values(byRule).filter((v) => v.impact === 'serious' || v.impact === 'critical');
const advisory = Object.values(byRule).filter((v) => v.impact === 'moderate' || v.impact === 'minor');
if (advisory.length) {
  console.log(`  非阻断建议（moderate/minor，需人工复核）：${advisory.length} 条规则`);
}
if (blocking.length) process.exitCode = 1;

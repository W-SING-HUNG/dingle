#!/usr/bin/env node
/**
 * 端到端关键链路（真实 Chromium + 真实服务 + 临时库）：
 *  1. 游客通过分享链接加入（填昵称）→ 单选投票 → 回显本人选票
 *  2. 登录页 next 参数防开放重定向 → 正常登录进入站内
 *  3. 分账：填入示例 → 保存 → 详情金额口径正确（分→元不放大）、无忙态残留
 *  4. 排班：填入示例 → 保存 → 详情可读、无忙态残留；.ics 日历导出合法
 *  5. 结果复核：取真实凭据 → 粘贴 → 复核通过（哈希一致）
 *
 * 用法：QA_BASE_URL=http://127.0.0.1:8977 node scripts/qa/e2e.mjs
 */
import { writeFileSync } from 'node:fs';
import { apiGet, apiJson, apiLogin, launchBrowser, reportPath, sleep, waitFor } from './lib.mjs';

const base = process.env.QA_BASE_URL || 'http://127.0.0.1:8787';
const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok: Boolean(ok), detail: String(detail).slice(0, 300) });
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
}

const demoCookie = await apiLogin(base, 'demo@dingle.app', 'dingle2026');
const created = await apiJson(base, 'POST', '/api/decisions', demoCookie, {
  title: '端到端验收：周末活动地点',
  description: '验证游客加入与投票链路',
  method: 'single_choice',
  options: [
    { id: 'opt_a', label: '方案甲 · 图书馆' },
    { id: 'opt_b', label: '方案乙 · 体育馆' }
  ],
  settings: {
    visibility: 'link',
    anonymity: 'none',
    liveResult: true,
    allowChange: true,
    deadline: null,
    threshold: 'majority',
    quorumPct: 0,
    guestAllowed: true
  }
});
if (created.status !== 201)
  throw new Error(`创建测试决策失败：${created.status} ${JSON.stringify(created.data)}`);
const decisionId = created.data.decision.id;

const browser = await launchBrowser({ port: Number(process.env.QA_CDP_PORT || 9339) });
const page = browser.page;
page.baseUrl = base;
const consoleErrors = [];
page.on('Runtime.exceptionThrown', (p) => {
  consoleErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || '异常');
});
page.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error') consoleErrors.push(p.args.map((a) => a.value ?? a.description ?? '').join(' '));
});

const clickText = (selector, text) =>
  page.evaluate(`(() => {
    const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => (e.textContent || '').trim().includes(${JSON.stringify(text)}) && !e.disabled);
    if (!el) return false;
    el.click();
    return true;
  })()`);

const fill = (selector, value) =>
  page.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);

const waitText = (text, timeout = 8000) =>
  waitFor(() => page.evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`), {
    timeout,
    label: `出现文本「${text}」`
  });

const waitPath = (re, timeout = 8000) =>
  waitFor(() => page.evaluate(`location.pathname`).then((p) => (re.test(p) ? p : '')), {
    timeout,
    label: `路由匹配 ${re}`
  });

try {
  /* ---------- 1. 游客加入 + 投票 ---------- */
  await page.send('Network.clearBrowserCookies');
  await page.setViewport(1440, 900);
  await page.navigate(`${base}/d/${decisionId}`);
  await waitText('参与投票');
  check('游客打开分享链接看到参与入口', true);
  await clickText('button', '参与投票');
  await waitText('填写昵称');
  await fill('input[aria-label="昵称"]', '小测');
  await clickText('button', '加入并参与投票');
  await waitText('提交选票');
  check('游客填昵称后进入投票表单', true);
  await page.evaluate(`document.querySelector('[role="radio"]').click()`);
  await clickText('button', '提交选票');
  await waitText('本人已投票');
  await sleep(300);
  const voteText = await page.evaluate(`document.body.innerText`);
  check('投票成功并回显所选选项', voteText.includes('方案甲 · 图书馆'), '本人选票回显');
  const detailAfterVote = await apiGet(base, `/api/decisions/${decisionId}`, demoCookie);
  // 创建者未投票，仅游客（昵称「小测」）投了 1 票；参与者 2 人
  check(
    '服务端记录游客选票：已投 1 票 / 参与者 2 人',
    detailAfterVote.decision?.votedCount === 1 && detailAfterVote.decision?.participantCount === 2,
    `votedCount=${detailAfterVote.decision?.votedCount} participantCount=${detailAfterVote.decision?.participantCount}`
  );

  /* ---------- 2. 登录页开放重定向防护 ---------- */
  await page.navigate(`${base}/login?next=//evil.example/hijack`);
  await fill('input[type="email"]', 'demo@dingle.app');
  await fill('input[type="password"]', 'dingle2026');
  await clickText('button[type="submit"]', '登录');
  const path = await waitPath(/^\/(app|$|me|new)/, 8000);
  const loc = await page.evaluate(`({ origin: location.origin, href: location.href })`);
  check(
    '非法 next 被丢弃且仍停留在本站',
    loc.origin === new URL(base).origin && !loc.href.includes('evil.example'),
    `${path} -> ${loc.href}`
  );
  await sleep(500);

  /* ---------- 3. 分账：示例 → 保存 → 详情金额口径 ---------- */
  await page.navigate(`${base}/split`);
  await waitText('填入示例');
  await clickText('button', '填入示例');
  await sleep(700);
  await clickText('button', '保存方案');
  const splitPath = await waitPath(/^\/split\/[0-9a-f-]+$/, 10000);
  await waitText('计算结果', 8000);
  await sleep(700);
  const splitText = await page.evaluate(`document.body.innerText`);
  check('分账保存后进入详情页', true, splitPath);
  check(
    '分账详情金额按元显示（示例合计 ¥180.00）',
    splitText.includes('¥180.00') && splitText.includes('火锅晚饭'),
    '18000 分 → ¥180.00'
  );
  check('分账详情金额按元展示，未放大 100 倍', !splitText.includes('¥18,000.00'), '无 ¥18,000.00');
  check('分账详情无「正在计算…」忙态残留', !splitText.includes('正在计算'), '忙态已复位');

  /* ---------- 4. 排班：示例 → 保存 → 详情 + .ics ---------- */
  await page.navigate(`${base}/schedule`);
  await waitText('填入示例');
  await clickText('button', '填入示例');
  await sleep(700);
  const saveLabel = (await page.evaluate(`document.body.innerText.includes('保存排班')`))
    ? '保存排班'
    : '保存方案';
  await clickText('button', saveLabel);
  const schedulePath = await waitPath(/^\/schedule\/[0-9a-f-]+$/, 10000);
  await waitText('求解结果', 8000);
  await sleep(700);
  const scheduleText = await page.evaluate(`document.body.innerText`);
  check('排班保存后进入详情页', true, schedulePath);
  check(
    '排班详情展示求解与班表',
    scheduleText.includes('班表') && /\d+\s*分|很均衡|较均衡|需协商/.test(scheduleText),
    '含班表与公平度'
  );
  check('排班详情无「正在求解…」忙态残留', !scheduleText.includes('正在求解'), '忙态已复位');
  const scheduleId = schedulePath.split('/').pop();
  const icsRes = await fetch(`${base}/api/schedules/${scheduleId}/ics`, { headers: { Cookie: demoCookie } });
  const icsText = await icsRes.text();
  check(
    '.ics 日历导出合法',
    icsRes.status === 200 &&
      /text\/calendar/i.test(icsRes.headers.get('content-type') || '') &&
      icsText.includes('BEGIN:VCALENDAR'),
    `HTTP ${icsRes.status} · ${(icsRes.headers.get('content-type') || '').slice(0, 30)}`
  );

  /* ---------- 5. 空间设置：改名保存并回显 ---------- */
  const spaces = await apiGet(base, '/api/spaces', demoCookie);
  // 列表 DTO 仅暴露 role，canManage 只在详情接口返回；owner/admin 即具备管理权限。
  const manageSpace = (spaces.items || []).find((s) => s.role === 'owner' || s.role === 'admin');
  if (manageSpace) {
    const originalName = manageSpace.name;
    const tempName = 'QA 临时空间';
    await page.navigate(`${base}/space/${manageSpace.id}`);
    await waitText(originalName);
    await clickText('button', '管理空间');
    await waitText('空间资料');
    await fill('#space-setting-name', tempName);
    await clickText('button', '保存');
    await waitText('空间资料已更新', 8000);
    const spaceText = await page.evaluate(`document.body.innerText`);
    check(
      '空间改名后标题更新为新名称',
      spaceText.includes(tempName),
      `原「${originalName}」→「${tempName}」`
    );
    // 还原原名，避免影响临时库之外的环境
    await apiJson(base, 'PATCH', `/api/spaces/${manageSpace.id}`, demoCookie, {
      name: originalName,
      purpose: manageSpace.purpose
    });
  } else {
    check('找到可管理的空间用于设置流程', false, 'seed 数据中无 canManage 空间');
  }

  /* ---------- 6. 结果复核 ---------- */
  const mine = await apiGet(base, '/api/me/decisions', demoCookie);
  const closed = (mine.items || []).find((d) => d.status === 'closed');
  if (!closed) throw new Error('seed 数据里没有已结束决策，无法验证复核链路');
  const ev = await apiGet(base, `/api/decisions/${closed.id}/evidence`, demoCookie);
  await page.navigate(`${base}/verify`);
  await waitText('开始复核');
  await fill('textarea', JSON.stringify(ev.evidence));
  await sleep(200);
  await clickText('button', '开始复核');
  await waitText('哈希一致，导出的选票与结果未被篡改', 8000);
  check('凭据复核通过（哈希一致）', true, `decision=${closed.id}`);
} catch (err) {
  check('端到端流程未抛异常', false, err instanceof Error ? err.message : String(err));
} finally {
  await browser.close();
}

const failed = checks.filter((c) => !c.ok);
const summary = {
  base,
  total: checks.length,
  passed: checks.length - failed.length,
  failed,
  consoleErrors,
  checks
};
const out = reportPath('qa-e2e.json');
writeFileSync(out, JSON.stringify(summary, null, 2));
console.log(`端到端完成：${summary.passed}/${summary.total} 通过，报告 ${out}`);
if (consoleErrors.length)
  console.log(`控制台错误 ${consoleErrors.length} 条：${consoleErrors.slice(0, 2).join(' | ')}`);
if (failed.length || consoleErrors.length) process.exitCode = 1;

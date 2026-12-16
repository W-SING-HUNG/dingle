/**
 * 前端自动化 QA 的最小 CDP 工具：零第三方依赖，Node 22 全局 fetch/WebSocket。
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function waitFor(fn, { timeout = 15000, interval = 150, label = 'condition' } = {}) {
  const start = Date.now();
  for (;;) {
    try {
      const value = await fn();
      if (value) return value;
    } catch {
      /* 继续轮询 */
    }
    if (Date.now() - start > timeout) throw new Error(`等待超时：${label}`);
    await sleep(interval);
  }
}

export function findChrome() {
  const candidates = [
    process.env.CHROME_BIN,
    '/usr/local/bin/chromium',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/opt/google/chrome/chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ].filter(Boolean);
  for (const p of candidates) if (existsSync(p)) return p;
  throw new Error('找不到 Chromium/Chrome，请设置 CHROME_BIN 环境变量');
}

export class CdpPage {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.seq = 0;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async open() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', () => reject(new Error('CDP WebSocket 连接失败')), { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || 'CDP 调用失败'));
        else resolve(msg.result);
        return;
      }
      if (msg.method) {
        for (const fn of this.listeners.get(msg.method) || []) fn(msg.params);
      }
    });
    await this.send('Page.enable');
    await this.send('Runtime.enable');
    await this.send('Network.enable');
    await this.send('Log.enable');
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
    return () => {
      const list = this.listeners.get(method) || [];
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    };
  }

  send(method, params = {}) {
    const id = (this.seq += 1);
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || '页面脚本执行失败');
    }
    return res.result?.value;
  }

  async setViewport(width, height, mobile = width < 500) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile
    });
  }

  async setCookie(cookie) {
    const [name, ...rest] = cookie.split('=');
    await this.send('Network.setCookie', {
      name,
      value: rest.join('='),
      url: this.baseUrl,
      path: '/',
      httpOnly: true,
      sameSite: 'Lax'
    });
  }

  async navigate(url, { settle = 250 } = {}) {
    await this.send('Page.navigate', { url });
    await waitFor(
      () => this.evaluate(`document.readyState === 'complete' && !!document.querySelector('#main')`),
      { timeout: 15000, label: `加载 ${url}` }
    );
    // 等待懒加载分包与首屏接口渲染完成（骨架消失或到达上限）
    await waitFor(
      () =>
        this.evaluate(
          `document.querySelectorAll('.dg-skel').length === 0 && document.querySelector('#main').innerText.trim().length > 0`
        ),
      { timeout: 6000, label: `内容渲染 ${url}` }
    ).catch(() => {});
    await sleep(settle);
  }

  async setTheme(theme) {
    await this.evaluate(`localStorage.setItem('dingle:theme', ${JSON.stringify(theme)})`);
  }

  async screenshot(path, { fullPage = true } = {}) {
    let params = { format: 'png' };
    if (fullPage) {
      const metrics = await this.send('Page.getLayoutMetrics');
      const size = metrics.cssContentSize || metrics.contentSize;
      const width = Math.ceil(size.width);
      const height = Math.min(Math.ceil(size.height), 6000);
      params = { ...params, captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 1 } };
    }
    const { data } = await this.send('Page.captureScreenshot', params);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, Buffer.from(data, 'base64'));
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      /* 忽略 */
    }
  }
}

export async function launchBrowser({ port = 9333, width = 1440, height = 900 } = {}) {
  const bin = findChrome();
  const profile = mkdtempSync(join(tmpdir(), 'dingle-qa-chrome-'));
  const cleanupProfile = () => {
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch {
      /* 忽略 */
    }
  };
  const proc = spawn(
    bin,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      `--window-size=${width},${height}`,
      'about:blank'
    ],
    { stdio: 'ignore' }
  );
  const endpoint = `http://127.0.0.1:${port}`;
  try {
    await waitFor(async () => (await fetch(`${endpoint}/json/version`)).ok, {
      timeout: 20000,
      label: 'Chromium 调试端口'
    });
    const targets = await (await fetch(`${endpoint}/json/list`)).json();
    const target = targets.find((t) => t.type === 'page');
    if (!target) throw new Error('没有可用的页面 target');
    const page = new CdpPage(target.webSocketDebuggerUrl);
    await page.open();
    await page.setViewport(width, height);
    return {
      page,
      async close() {
        page.close();
        try {
          proc.kill('SIGKILL');
        } catch {
          /* 忽略 */
        }
        await sleep(200);
        cleanupProfile();
      }
    };
  } catch (err) {
    try {
      proc.kill('SIGKILL');
    } catch {
      /* 忽略 */
    }
    cleanupProfile();
    throw err;
  }
}

/** 通过 HTTP 登录拿会话 Cookie（dg_sid=...），供浏览器注入 */
export async function apiLogin(base, email, password) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({ email, password })
  });
  if (!res.ok) throw new Error(`登录失败：HTTP ${res.status}`);
  const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  const raw = cookies[0] || res.headers.get('set-cookie') || '';
  const cookie = raw.split(';')[0];
  if (!cookie.startsWith('dg_sid=')) throw new Error('登录响应没有返回会话 Cookie');
  return cookie;
}

export async function apiGet(base, path, cookie) {
  const res = await fetch(`${base}${path}`, { headers: cookie ? { Cookie: cookie } : {} });
  if (!res.ok) throw new Error(`GET ${path} 失败：HTTP ${res.status}`);
  return res.json();
}

export async function apiJson(base, method, path, cookie, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      Origin: base
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data, headers: res.headers };
}

export function collectErrors(page) {
  const errors = [];
  page.on('Runtime.exceptionThrown', (p) => {
    errors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || '异常');
  });
  page.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error') errors.push(p.args.map((a) => a.value ?? a.description ?? '').join(' '));
  });
  page.on('Log.entryAdded', (p) => {
    if (p.entry?.level === 'error') errors.push(p.entry.text);
  });
  return errors;
}

export function reportPath(name) {
  const dir = process.env.QA_REPORT_DIR || 'qa-reports';
  mkdirSync(dir, { recursive: true });
  return join(dir, name);
}

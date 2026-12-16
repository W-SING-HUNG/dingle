#!/usr/bin/env node
/**
 * 前端自动化验收一键入口：
 *   临时数据库 + seed → 起独立端口服务 → 依次跑 冒烟 / axe 可访问性 / 端到端
 * 用法：npm run qa:web  [-- --only=smoke,a11y]  （需要本机有 Chromium/Chrome，或设置 CHROME_BIN）
 * 产物：qa-reports/qa-*.json 与 QA_SHOTS_DIR（默认 /tmp/dingle-qa-shots）截图
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const onlyArg = process.argv.find((a) => a.startsWith('--only='));
const steps = onlyArg ? onlyArg.slice(7).split(',') : ['smoke', 'a11y', 'e2e'];
const port = Number(process.env.QA_PORT || 8977);
const base = `http://127.0.0.1:${port}`;
const tmp = mkdtempSync(join(tmpdir(), 'dingle-qa-'));
const dbFile = join(tmp, 'qa.db');
const env = {
  ...process.env,
  DINGLE_DB: dbFile,
  PORT: String(port),
  HOST: '127.0.0.1',
  NODE_ENV: 'test',
  QA_BASE_URL: base,
  QA_SHOTS_DIR: process.env.QA_SHOTS_DIR || '/tmp/dingle-qa-shots'
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!existsSync(join(root, 'dist/index.html'))) {
  console.error('缺少 dist/index.html，请先 npm run build');
  process.exit(1);
}

const seed = spawnSync(process.execPath, ['scripts/seed.js'], { cwd: root, env, encoding: 'utf8' });
if (seed.status !== 0) {
  console.error('seed 失败：', seed.stderr || seed.stdout);
  process.exit(1);
}

const server = spawn(process.execPath, ['server/index.js'], {
  cwd: root,
  env,
  stdio: ['ignore', 'pipe', 'pipe']
});
let serverLog = '';
server.stdout.on('data', (d) => (serverLog += d));
server.stderr.on('data', (d) => (serverLog += d));

let failed = 0;
try {
  let healthy = false;
  for (let i = 0; i < 60; i += 1) {
    try {
      const r = await fetch(`${base}/api/health`);
      if (r.ok) {
        healthy = true;
        break;
      }
    } catch {
      /* 等待启动 */
    }
    await sleep(200);
  }
  if (!healthy) throw new Error(`服务未能启动：\n${serverLog}`);

  for (const step of steps) {
    const script = join(here, `${step}.mjs`);
    if (!existsSync(script)) {
      console.error(`未知步骤：${step}`);
      failed += 1;
      continue;
    }
    console.log(`\n===== QA: ${step} =====`);
    const r = spawnSync(process.execPath, [script], { cwd: root, env, stdio: 'inherit' });
    if (r.status !== 0) failed += 1;
  }
} catch (err) {
  console.error(String(err));
  failed += 1;
} finally {
  server.kill('SIGTERM');
  await sleep(300);
  try {
    server.kill('SIGKILL');
  } catch {
    /* 忽略 */
  }
  rmSync(tmp, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);

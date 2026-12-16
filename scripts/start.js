#!/usr/bin/env node
/**
 * 一键启动：构建前端（如缺失）→ 启动后端。
 * 用法：npm start            首次或缺 dist 时自动构建
 *       npm start -- --build 强制重新构建
 */
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const dist = resolve(root, 'dist', 'index.html');
const forceBuild = process.argv.includes('--build');

if (forceBuild || !existsSync(dist)) {
  console.log('[start] 正在构建前端…');
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const res = spawnSync(npm, ['run', 'build'], {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32'
  });
  if (res.status !== 0) {
    console.error('[start] 前端构建失败，已中止。');
    process.exit(res.status || 1);
  }
} else {
  console.log('[start] 使用已有构建产物（如需重建：npm start -- --build）');
}

await import('../server/index.js');

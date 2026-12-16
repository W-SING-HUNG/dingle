#!/usr/bin/env node
/**
 * 定了 Dingle —— SQLite 快照与完整性校验工具。
 *
 * 供 deploy/backup.sh 与 deploy/restore.sh 调用，单独成文件的原因：
 * 此前把 Node 程序内嵌在 `node -e '...'` 的单引号里，程序内部的 SQL 字符串
 * 也含单引号（VACUUM INTO '...'），shell 会提前截断，Node 收到残缺代码并以
 * ERR_SQLITE_ERROR 失败。改为独立 .mjs 文件后不再经过 shell 引号解析。
 *
 * 用法：
 *   node deploy/sqlite-tools.mjs snapshot <源库> <目标快照>
 *   node deploy/sqlite-tools.mjs verify   <数据库文件>
 *
 * 退出码：0 成功；1 校验失败或参数错误。
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SQLITE_HEADER = 'SQLite format 3\u0000';

function fail(message) {
  console.error(`[sqlite-tools] ${message}`);
  process.exit(1);
}

/** 把路径安全地嵌进 SQL 字符串字面量（VACUUM INTO 不支持绑定参数）。 */
function quoteSqlString(value) {
  return "'" + String(value).replace(/'/g, "''") + "'";
}

/** PRAGMA integrity_check 必须返回单行 ok。 */
function assertIntegrity(db, label) {
  const row = db.prepare('PRAGMA integrity_check').get();
  const value = row && (row.integrity_check ?? row['integrity_check']);
  if (value !== 'ok') {
    fail(`${label}完整性校验未通过: ${JSON.stringify(row)}`);
  }
}

function assertSqliteFile(file) {
  let head;
  try {
    head = fs.readFileSync(file).subarray(0, 16).toString('utf8');
  } catch (error) {
    fail(`无法读取文件 ${file}: ${error.message}`);
  }
  if (head !== SQLITE_HEADER) {
    fail(`${file} 不是有效的 SQLite 数据库文件（文件头不匹配）`);
  }
}

function snapshot(source, target) {
  if (!fs.existsSync(source)) fail(`源库不存在：${source}`);
  fs.mkdirSync(path.dirname(path.resolve(target)), { recursive: true });

  // 目标已存在时 VACUUM INTO 会报错，先清理同名残留与其 WAL 兄弟文件。
  for (const suffix of ['', '-wal', '-shm']) {
    fs.rmSync(target + suffix, { force: true });
  }

  const db = new DatabaseSync(source);
  try {
    db.exec(`VACUUM INTO ${quoteSqlString(target)}`);
  } finally {
    db.close();
  }

  const snap = new DatabaseSync(target, { readOnly: true });
  try {
    assertIntegrity(snap, '快照');
  } finally {
    snap.close();
  }
}

function verify(file) {
  if (!fs.existsSync(file)) fail(`数据库文件不存在：${file}`);
  assertSqliteFile(file);
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    assertIntegrity(db, '备份文件');
  } finally {
    db.close();
  }
}

const [command, first, second] = process.argv.slice(2);

switch (command) {
  case 'snapshot':
    if (!first || !second) fail('用法：snapshot <源库> <目标快照>');
    snapshot(first, second);
    break;
  case 'verify':
    if (!first) fail('用法：verify <数据库文件>');
    verify(first);
    break;
  default:
    fail(`未知命令：${command ?? '(空)'}；可用命令：snapshot、verify`);
}

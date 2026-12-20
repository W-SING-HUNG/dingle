/**
 * 数据层：node:sqlite（Node 22 内置），单文件库，参数化 SQL。
 * 约定：所有金额用整数分；所有时间为 ISO 字符串。
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..');
const DB_PATH = process.env.DINGLE_DB || resolve(ROOT, 'data', 'dingle.db');

mkdirSync(dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
// SQLite 写锁等待上限 4000ms，并发写冲突时在该窗口内重试。
db.exec('PRAGMA busy_timeout = 4000;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT 'd1',
  plan TEXT NOT NULL DEFAULT 'free',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS guests (
  key TEXT PRIMARY KEY,
  name TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS spaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT 'other',
  owner_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS space_members (
  space_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  joined_at TEXT NOT NULL,
  PRIMARY KEY (space_id, user_id),
  FOREIGN KEY (space_id) REFERENCES spaces(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS invites (
  code TEXT PRIMARY KEY,
  space_id TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT,
  max_uses INTEGER NOT NULL DEFAULT 0,
  uses INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (space_id) REFERENCES spaces(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS decisions (
  id TEXT PRIMARY KEY,
  space_id TEXT,
  owner_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL,
  options_json TEXT NOT NULL,
  settings_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  deadline TEXT,
  created_at TEXT NOT NULL,
  closed_at TEXT,
  canceled_at TEXT,
  result_json TEXT,
  FOREIGN KEY (space_id) REFERENCES spaces(id) ON DELETE SET NULL,
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS participants (
  id TEXT PRIMARY KEY,
  decision_id TEXT NOT NULL,
  user_id TEXT,
  guest_key TEXT,
  name TEXT NOT NULL,
  weight REAL NOT NULL DEFAULT 1,
  joined_at TEXT NOT NULL,
  FOREIGN KEY (decision_id) REFERENCES decisions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ballots (
  id TEXT PRIMARY KEY,
  decision_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (decision_id, participant_id),
  FOREIGN KEY (decision_id) REFERENCES decisions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS splits (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  space_id TEXT,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  result_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  space_id TEXT,
  title TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  result_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor TEXT,
  kind TEXT NOT NULL,
  ref_type TEXT,
  ref_id TEXT,
  data_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_decisions_owner ON decisions(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_decisions_space ON decisions(space_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_participants_decision ON participants(decision_id);
CREATE INDEX IF NOT EXISTS idx_participants_user ON participants(user_id);
CREATE INDEX IF NOT EXISTS idx_ballots_decision ON ballots(decision_id);
CREATE INDEX IF NOT EXISTS idx_ballots_participant ON ballots(participant_id);
CREATE INDEX IF NOT EXISTS idx_events_ref ON events(ref_type, ref_id);
CREATE INDEX IF NOT EXISTS idx_events_actor ON events(actor, id DESC);
CREATE INDEX IF NOT EXISTS idx_members_user ON space_members(user_id);
CREATE INDEX IF NOT EXISTS idx_splits_owner ON splits(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_schedules_owner ON schedules(owner_id, created_at DESC);
-- 同一决策下同一登录身份或同一游客身份仅一条参与者记录，并发加入由唯一索引兜底。
CREATE UNIQUE INDEX IF NOT EXISTS idx_participants_identity
  ON participants(decision_id, COALESCE(user_id, guest_key));
CREATE INDEX IF NOT EXISTS idx_events_at ON events(at);
`);

/**
 * 预编译语句按 SQL 文本缓存。node:sqlite 每次 prepare 都会重新编译 SQL，
 * 缓存命中后省去重复编译开销。上限 256 条，按插入顺序淘汰最旧条目。
 */
const STATEMENT_CACHE_MAX = 256;
const statementCache = new Map();

function prepare(sql) {
  const cached = statementCache.get(sql);
  if (cached) return cached;
  const statement = db.prepare(sql);
  if (statementCache.size >= STATEMENT_CACHE_MAX) {
    const oldest = statementCache.keys().next().value;
    statementCache.delete(oldest);
  }
  statementCache.set(sql, statement);
  return statement;
}

/**
 * 数据库连通性探针：执行一条只读语句，返回 'ok' 或 'error'。
 * @param {DatabaseSync} [instance] 待探测的连接，默认全局库连接
 * @returns {'ok' | 'error'}
 */
export function probeDatabase(instance = db) {
  try {
    instance.prepare('SELECT 1 AS x').get();
    return 'ok';
  } catch {
    return 'error';
  }
}

/** 查询多行并返回全部行；参数以预编译语句绑定。 */
export function all(sql, ...params) {
  return prepare(sql).all(...params);
}
/** 查询单行；无结果返回 null。 */
export function get(sql, ...params) {
  return prepare(sql).get(...params) ?? null;
}
/** 执行写语句并返回 { changes, lastInsertRowid } 结果。 */
export function run(sql, ...params) {
  return prepare(sql).run(...params);
}
/**
 * 事务。
 *
 * 嵌套保护：外层事务进行中再次进入 tx() 时复用外层事务，直接回调 fn()，
 * 跳过 BEGIN/COMMIT/ROLLBACK，避免 SAVEPOINT 误用或内层把外层事务提前提交。
 */
let inTransaction = false;

export function tx(fn) {
  if (inTransaction) return fn();
  db.exec('BEGIN IMMEDIATE');
  inTransaction = true;
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw err;
  } finally {
    inTransaction = false;
  }
}

/** 记录审计事件（失败不抛出） */
export function logEvent({ kind, actor = null, refType = null, refId = null, data = null }) {
  try {
    run(
      'INSERT INTO events (at, actor, kind, ref_type, ref_id, data_json) VALUES (?, ?, ?, ?, ?, ?)',
      new Date().toISOString(),
      actor,
      kind,
      refType,
      refId,
      data ? JSON.stringify(data) : null
    );
  } catch {
    /* 审计日志不得影响主流程 */
  }
}

/**
 * 删除超过保留期的审计事件。
 * @param {number} retentionDays 保留天数；非整数或 <=0 时回退默认 180 天。
 * @param {DatabaseSync} [instance] 待清理的连接，默认全局库连接
 * @returns {number} 实际删除的行数
 */
export function pruneExpiredEvents(retentionDays = 180, instance = db) {
  const days = Number.isInteger(retentionDays) && retentionDays > 0 ? retentionDays : 180;
  const cutoff = new Date(Date.now() - days * 86_400_000).toISOString();
  return instance.prepare('DELETE FROM events WHERE at < ?').run(cutoff).changes;
}

export const paths = { ROOT, DB_PATH };

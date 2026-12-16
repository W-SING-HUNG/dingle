/** 鉴权：scrypt 口令散列 + 服务端会话 Cookie + 游客身份 Cookie。 */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { get, run } from './db.js';

const SCRYPT_KEYLEN = 64;
const SESSION_DAYS = 30;

/** 会话令牌落库只存 sha256 摘要：数据库 / 备份泄露也不能直接重放会话 */
function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

/** 占位散列：账号不存在时也跑一遍 scrypt，避免用响应时序枚举邮箱 */
export const DUMMY_STORED = hashPassword('dingle-dummy-timing-equalizer-2026');

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  try {
    const [scheme, salt, hash] = String(stored).split('$');
    if (scheme !== 'scrypt' || !salt || !hash) return false;
    const calc = scryptSync(password, salt, SCRYPT_KEYLEN);
    const expected = Buffer.from(hash, 'hex');
    if (expected.length !== calc.length) return false;
    return timingSafeEqual(calc, expected);
  } catch {
    return false;
  }
}

export function newToken(bytes = 32) {
  return randomBytes(bytes).toString('base64url');
}

/**
 * 当前请求是否应该下发 Secure Cookie。
 * 优先级：环境变量显式指定 > 可信代理透传的 X-Forwarded-Proto。
 * 只有配置了 DINGLE_TRUST_PROXY=1（说明前面确实有我们自己的反代）才采信该头，
 * 否则伪造一个 https 头只会让自己拿不到 Cookie，不影响他人。
 */
export function requestIsSecure(ctx) {
  const flag = process.env.DINGLE_COOKIE_SECURE;
  if (flag === '1') return true;
  if (flag === '0') return false;
  if (process.env.DINGLE_TRUST_PROXY !== '1') return false;
  const raw = ctx?.req?.headers?.['x-forwarded-proto'];
  const proto = (Array.isArray(raw) ? raw[0] : String(raw || '')).split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

export function createSession(userId, ctx = null) {
  const token = newToken();
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86400_000);
  run(
    'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    hashToken(token),
    userId,
    now.toISOString(),
    expires.toISOString()
  );
  return { token, maxAge: SESSION_DAYS * 86400, secure: requestIsSecure(ctx) };
}

/** 清理已过期的会话记录（登录/注册时顺手调用，防止表无限膨胀） */
export function purgeExpiredSessions() {
  run('DELETE FROM sessions WHERE expires_at < ?', new Date().toISOString());
}

export function destroySession(token) {
  if (!token) return;
  run('DELETE FROM sessions WHERE token = ?', hashToken(token));
}

export function userBySession(token) {
  if (!token) return null;
  const row = get(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > ?`,
    hashToken(token),
    new Date().toISOString()
  );
  return row || null;
}

/** 游客身份：无 Cookie 时创建并写回 */
export function ensureGuest(ctx, name = null) {
  const secure = requestIsSecure(ctx);
  let key = ctx.cookies.dg_gid;
  if (!key) {
    key = 'g_' + newToken(18);
    ctx.setCookie('dg_gid', key, { maxAge: 365 * 86400, secure });
    ctx.guestKey = key;
    run(
      'INSERT OR IGNORE INTO guests (key, name, created_at) VALUES (?, ?, ?)',
      key,
      null,
      new Date().toISOString()
    );
  }
  if (name) {
    run('UPDATE guests SET name = ? WHERE key = ?', String(name).slice(0, 24), key);
  }
  const row = get('SELECT * FROM guests WHERE key = ?', key);
  return { key, name: row?.name || null };
}

export function guestByKey(key) {
  if (!key) return null;
  return get('SELECT * FROM guests WHERE key = ?', key) || null;
}

export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatar: row.avatar,
    plan: row.plan,
    createdAt: row.created_at
  };
}

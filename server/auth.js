/** 鉴权：scrypt 口令散列 + 服务端会话 Cookie + 游客身份 Cookie。 */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { get, run } from './db.js';
import { cleanText } from './http.js';

const SCRYPT_KEYLEN = 64;
const SESSION_DAYS = 30;

/** 会话令牌落库只存 sha256 摘要：数据库 / 备份泄露也不能直接重放会话 */
function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

/** 占位散列：账号不存在时也跑一遍 scrypt，避免用响应时序枚举邮箱 */
export const DUMMY_STORED = hashPassword('dingle-dummy-timing-equalizer-2026');

/** 使用 scrypt 生成口令散列，格式为 `scrypt$<salt>$<hash>`。 */
export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

/** 以恒定时间比较校验口令散列；格式不合法或比较失败返回 false。 */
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

/**
 * 生成会话令牌：密码学随机字节，base64url 编码。
 * @param {number} [bytes=32] 随机字节长度
 * @returns {string} 明文凭据
 */
export function newToken(bytes = 32) {
  return randomBytes(bytes).toString('base64url');
}

/**
 * 判断当前请求是否应下发 Secure Cookie。
 * 优先级：环境变量显式指定 > 可信代理透传的 X-Forwarded-Proto。
 * 仅在 DINGLE_TRUST_PROXY=1 时采信该头；直连场景下该头可被伪造，不予采信。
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

/** 创建会话：落库令牌摘要，返回明文令牌、有效期与 Secure 标记。 */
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

/** 清理已过期会话记录；在登录 / 注册流程中调用，防止会话表无限增长。 */
export function purgeExpiredSessions() {
  run('DELETE FROM sessions WHERE expires_at < ?', new Date().toISOString());
}

/** 按令牌摘要删除会话记录。 */
export function destroySession(token) {
  if (!token) return;
  run('DELETE FROM sessions WHERE token = ?', hashToken(token));
}

/** 按令牌查询未过期会话对应的用户；无会话或已过期返回 null。 */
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

/** 确保游客身份：无 Cookie 时创建游客标识并写回；有名字时更新游客展示名。 */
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
    run('UPDATE guests SET name = ? WHERE key = ?', cleanText(name).slice(0, 24), key);
  }
  const row = get('SELECT * FROM guests WHERE key = ?', key);
  return { key, name: row?.name || null };
}

/** 按游客标识查询游客记录；不存在返回 null。 */
export function guestByKey(key) {
  if (!key) return null;
  return get('SELECT * FROM guests WHERE key = ?', key) || null;
}

/** 去除口令散列等敏感字段后的公开用户视图。 */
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

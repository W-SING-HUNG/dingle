/**
 * 认证与账号路由。
 */
import { get, run, logEvent } from '../db.js';
import {
  createSession,
  destroySession,
  DUMMY_STORED,
  ensureGuest,
  hashPassword,
  publicUser,
  purgeExpiredSessions,
  verifyPassword
} from '../auth.js';
import { HttpError, bad, cleanText, conflict, rateLimit, unauthorized } from '../http.js';
import { randomInt } from 'node:crypto';

const AVATARS = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8'];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function cleanEmail(v) {
  const email = String(v || '')
    .trim()
    .toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 120) throw bad('请填写正确的邮箱地址');
  return email;
}

export function cleanPassword(v) {
  const pw = String(v || '');
  if (pw.length < 8) throw bad('密码至少 8 位');
  if (pw.length > 72) throw bad('密码太长（最多 72 位）');
  return pw;
}

/** 清洗用户 / 参与者展示名：剔除控制字符，限制长度 1–24 字。 */
export function cleanName(v, field = '名称') {
  const name = cleanText(v).trim();
  if (name.length < 1) throw bad(`${field} 不能为空`);
  if (name.length > 24) throw bad(`${field} 最多 24 个字`);
  return name;
}

export function register(router) {
  router.post('/api/auth/register', (ctx) => {
    if (!rateLimit(`reg:${ctx.ip}`, 12, 60_000)) {
      throw tooMany('注册过于频繁，请稍后再试');
    }
    purgeExpiredSessions();
    const email = cleanEmail(ctx.body.email);
    const password = cleanPassword(ctx.body.password);
    const name = cleanName(ctx.body.name, '昵称');
    if (get('SELECT id FROM users WHERE email = ?', email)) {
      throw conflict('该邮箱已注册，可直接登录');
    }
    const id = globalThis.crypto.randomUUID();
    const avatar = AVATARS[randomInt(0, AVATARS.length)];
    try {
      run(
        'INSERT INTO users (id, email, name, pass_hash, avatar, plan, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        id,
        email,
        name,
        hashPassword(password),
        avatar,
        'free',
        new Date().toISOString()
      );
    } catch (err) {
      // 并发注册撞唯一约束时兜底返回 409，不抛 500。
      if (String(err?.message).includes('UNIQUE constraint failed')) {
        throw conflict('该邮箱已注册，可直接登录');
      }
      throw err;
    }
    const { token, maxAge, secure } = createSession(id, ctx);
    ctx.setCookie('dg_sid', token, { maxAge, secure });
    const user = get('SELECT * FROM users WHERE id = ?', id);
    logEvent({ kind: 'user.register', actor: id, refType: 'user', refId: id });
    ctx.json(201, { user: publicUser(user) });
  });

  router.post('/api/auth/login', (ctx) => {
    const email = String(ctx.body.email || '')
      .trim()
      .toLowerCase();
    if (!rateLimit(`login:${ctx.ip}`, 20, 60_000) || !rateLimit(`login:${ctx.ip}:${email}`, 10, 60_000)) {
      throw tooMany('操作过于频繁，请 1 分钟后再试');
    }
    purgeExpiredSessions();
    const user = get('SELECT * FROM users WHERE email = ?', email);
    const password = String(ctx.body.password || '');
    if (!user) {
      // 账号不存在也跑一次同等开销的散列校验，抹平登录响应时序差。
      verifyPassword(password, DUMMY_STORED);
      throw unauthorized('邮箱或密码不正确');
    }
    if (!verifyPassword(password, user.pass_hash)) {
      throw unauthorized('邮箱或密码不正确');
    }
    const { token, maxAge, secure } = createSession(user.id, ctx);
    ctx.setCookie('dg_sid', token, { maxAge, secure });
    logEvent({ kind: 'user.login', actor: user.id, refType: 'user', refId: user.id });
    ctx.json(200, { user: publicUser(user) });
  });

  router.post('/api/auth/logout', (ctx) => {
    destroySession(ctx.cookies.dg_sid);
    ctx.clearCookie('dg_sid');
    ctx.json(200, { ok: true });
  });

  router.get('/api/auth/me', (ctx) => {
    const guestRow = ctx.guestKey ? get('SELECT * FROM guests WHERE key = ?', ctx.guestKey) : null;
    ctx.json(200, {
      user: ctx.user ? publicUser(ctx.user) : null,
      guest: guestRow ? { key: guestRow.key, name: guestRow.name || null } : null
    });
  });

  router.post('/api/auth/guest', (ctx) => {
    if (!rateLimit(`guest:${ctx.ip}`, 60, 60_000)) {
      throw tooMany('操作过于频繁，请稍后再试');
    }
    const name = ctx.body?.name ? cleanName(ctx.body.name, '昵称') : null;
    const guest = ensureGuest(ctx, name);
    ctx.json(200, { guest: { key: guest.key, name: guest.name } });
  });

  router.patch('/api/me', (ctx) => {
    if (!ctx.user) throw unauthorized();
    const fields = [];
    const params = [];
    if (ctx.body.name !== undefined) {
      fields.push('name = ?');
      params.push(cleanName(ctx.body.name, '昵称'));
    }
    if (ctx.body.avatar !== undefined) {
      const av = String(ctx.body.avatar);
      if (!AVATARS.includes(av)) throw bad('头像编号不合法');
      fields.push('avatar = ?');
      params.push(av);
    }
    if (!fields.length) throw bad('没有要更新的字段');
    params.push(ctx.user.id);
    run(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, ...params);
    ctx.json(200, { user: publicUser(get('SELECT * FROM users WHERE id = ?', ctx.user.id)) });
  });
}

function tooMany(message) {
  return new HttpError(429, 'RATE_LIMITED', message);
}

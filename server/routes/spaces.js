/**
 * 空间路由。
 */
import { all, get, run, tx, logEvent } from '../db.js';
import {
  HttpError,
  bad,
  cleanText,
  conflict,
  forbidden,
  notFound,
  rateLimit,
  unauthorized
} from '../http.js';
import {
  PURPOSE_LABEL,
  PURPOSES,
  assertMember,
  batchSpaceStats,
  createInvite,
  joinByCode,
  loadSpaceRow,
  spaceDto
} from '../service/space.js';
import { listDecisions } from '../service/decision.js';

function requireUser(ctx) {
  if (!ctx.user) throw unauthorized('请先登录');
  return ctx.user;
}

export function register(router) {
  router.get('/api/spaces', (ctx) => {
    if (!ctx.user) {
      ctx.json(200, { items: [], nextCursor: null });
      return;
    }
    const rows = all(
      `SELECT s.* FROM spaces s JOIN space_members m ON m.space_id = s.id
        WHERE m.user_id = ? ORDER BY s.created_at DESC LIMIT 40`,
      ctx.user.id
    );
    const stats = batchSpaceStats(rows.map((r) => r.id));
    ctx.json(200, {
      items: rows.map((r) => spaceDto(r, ctx.user.id, { stats: stats.get(r.id) })),
      nextCursor: null
    });
  });

  router.post('/api/spaces', (ctx) => {
    const user = requireUser(ctx);
    const name = cleanText(ctx.body.name).trim();
    if (name.length < 2) throw bad('空间名称至少 2 个字');
    if (name.length > 30) throw bad('空间名称最多 30 个字');
    const purpose = PURPOSES.includes(ctx.body.purpose) ? ctx.body.purpose : 'other';
    const id = globalThis.crypto.randomUUID();
    const now = new Date().toISOString();
    tx(() => {
      run(
        'INSERT INTO spaces (id, name, purpose, owner_id, created_at) VALUES (?, ?, ?, ?, ?)',
        id,
        name,
        purpose,
        user.id,
        now
      );
      run(
        'INSERT INTO space_members (space_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)',
        id,
        user.id,
        'owner',
        now
      );
    });
    logEvent({ kind: 'space.create', actor: user.id, refType: 'space', refId: id });
    ctx.json(201, { space: spaceDto(loadSpaceRow(id), user.id, { withDetail: true }) });
  });

  /** 更新空间名称与用途：仅 owner / admin 可操作。 */
  router.patch('/api/spaces/:id', (ctx) => {
    const user = requireUser(ctx);
    const row = loadSpaceRow(ctx.params.id);
    assertMember(row.id, user.id, { needManage: true });
    const body = ctx.body || {};
    let name = row.name;
    if (body.name !== undefined) {
      name = cleanText(body.name).trim();
      if (name.length < 2) throw bad('空间名称至少 2 个字');
      if (name.length > 30) throw bad('空间名称最多 30 个字');
    }
    let purpose = row.purpose;
    if (body.purpose !== undefined) {
      if (!PURPOSES.includes(body.purpose)) throw bad('空间用途取值不合法');
      purpose = body.purpose;
    }
    run('UPDATE spaces SET name = ?, purpose = ? WHERE id = ?', name, purpose, row.id);
    logEvent({ kind: 'space.update', actor: user.id, refType: 'space', refId: row.id });
    ctx.json(200, { space: spaceDto(loadSpaceRow(row.id), user.id, { withDetail: true }) });
  });

  router.get('/api/spaces/:id', (ctx) => {
    const row = loadSpaceRow(ctx.params.id);
    const role = ctx.user ? assertMember(row.id, ctx.user.id) : null;
    if (!role) throw unauthorized('请先登录');
    const decisions = listDecisions(ctx, { spaceId: row.id, limit: 40 });
    ctx.json(200, {
      space: spaceDto(row, ctx.user.id, { withDetail: true }),
      decisions
    });
  });

  router.post('/api/spaces/:id/invites', (ctx) => {
    const user = requireUser(ctx);
    const row = loadSpaceRow(ctx.params.id);
    assertMember(row.id, user.id, { needManage: true });
    const invite = createInvite(row.id, user.id, {
      maxUses: Number(ctx.body.maxUses) || 0,
      ttlHours: Number(ctx.body.ttlHours) || 168
    });
    logEvent({ kind: 'space.invite', actor: user.id, refType: 'space', refId: row.id });
    ctx.json(201, { ...invite, spaceId: row.id, spaceName: row.name });
  });

  router.post('/api/spaces/join', (ctx) => {
    const user = requireUser(ctx);
    if (!rateLimit(`join:${ctx.ip}`, 10, 60_000)) {
      throw new HttpError(429, 'RATE_LIMITED', '操作过于频繁，请稍后再试');
    }
    if (!ctx.body.code) throw bad('请填写邀请码');
    const { row, joined } = joinByCode(ctx.body.code, user.id);
    // 幂等：已是成员时不重复记加入事件，避免动态流出现重复条目。
    if (joined) logEvent({ kind: 'space.join', actor: user.id, refType: 'space', refId: row.id });
    ctx.json(200, { space: spaceDto(row, user.id, { withDetail: true }), joined });
  });

  router.del('/api/spaces/:id/members/:userId', (ctx) => {
    const user = requireUser(ctx);
    const row = loadSpaceRow(ctx.params.id);
    const targetId = ctx.params.userId;
    const myRole = assertMember(row.id, user.id);
    const target = get('SELECT * FROM space_members WHERE space_id = ? AND user_id = ?', row.id, targetId);
    if (!target) throw notFound('该用户不在空间内');
    if (targetId === row.owner_id) throw conflict('空间创建者不可被移除');
    if (targetId !== user.id && myRole !== 'owner' && myRole !== 'admin') {
      throw forbidden('仅管理员可移除成员');
    }
    run('DELETE FROM space_members WHERE space_id = ? AND user_id = ?', row.id, targetId);
    ctx.json(200, { ok: true });
  });

  /** 调整成员角色：仅空间 owner 可操作；admin 无权升降；owner 角色不可改。 */
  router.patch('/api/spaces/:id/members/:userId', (ctx) => {
    const user = requireUser(ctx);
    const row = loadSpaceRow(ctx.params.id);
    if (row.owner_id !== user.id) throw forbidden('仅空间创建者可调整成员角色');
    const targetId = ctx.params.userId;
    const target = get('SELECT * FROM space_members WHERE space_id = ? AND user_id = ?', row.id, targetId);
    if (!target) throw notFound('该用户不在空间内');
    if (targetId === row.owner_id) throw conflict('空间创建者角色不可修改');
    const role = ctx.body?.role;
    if (role !== 'admin' && role !== 'member') throw bad('角色只能为管理员或成员');
    if (target.role !== role) {
      run('UPDATE space_members SET role = ? WHERE space_id = ? AND user_id = ?', role, row.id, targetId);
      logEvent({
        kind: 'space.role',
        actor: user.id,
        refType: 'space',
        refId: row.id,
        data: { target: targetId, role }
      });
    }
    ctx.json(200, { space: spaceDto(row, user.id, { withDetail: true }) });
  });

  router.get('/api/meta/purposes', (ctx) => {
    ctx.json(200, { items: PURPOSES.map((p) => ({ id: p, label: PURPOSE_LABEL[p] })) });
  });
}

/**
 * 公平分配路由（AA 分账 / 权重分摊 / 物品分配 / 房租分摊）。
 */
import { all, get, run, logEvent } from '../db.js';
import {
  HttpError,
  bad,
  cleanDeep,
  cleanText,
  notFound,
  rateLimit,
  unauthorized,
  safeJsonParse
} from '../http.js';
import { computeSplit } from '../engine/fairness.js';
import { assertMember } from '../service/space.js';

const KINDS = ['bill', 'share', 'assign', 'rent'];

export const KIND_LABEL = {
  bill: 'AA 分账',
  share: '权重分摊',
  assign: '物品分配',
  rent: '房租分摊'
};

function requireUser(ctx) {
  if (!ctx.user) throw unauthorized('请先登录');
  return ctx.user;
}

/** 归属校验：非所有者一律按 404 处理，不泄露方案是否存在。 */
function requireOwner(row, user) {
  if (!user) throw unauthorized('请先登录');
  if (row.owner_id !== user.id) throw notFound('该方案不存在或已被删除');
}

function compute(kind, payload) {
  try {
    return computeSplit(kind, payload);
  } catch (err) {
    throw bad(err?.message || '计算出错，请检查输入');
  }
}

function dto(row) {
  return {
    id: row.id,
    kind: row.kind,
    kindLabel: KIND_LABEL[row.kind] || row.kind,
    title: row.title,
    payload: safeJsonParse(row.payload_json, {}),
    result: safeJsonParse(row.result_json, null),
    ownerId: row.owner_id,
    spaceId: row.space_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function register(router) {
  router.get('/api/splits', (ctx) => {
    if (!ctx.user) {
      ctx.json(200, { items: [], nextCursor: null });
      return;
    }
    const rows = all(
      'SELECT * FROM splits WHERE owner_id = ? ORDER BY created_at DESC LIMIT 40',
      ctx.user.id
    );
    ctx.json(200, { items: rows.map(dto), nextCursor: null });
  });

  router.post('/api/splits', (ctx) => {
    const user = requireUser(ctx);
    if (!rateLimit(`split:${user.id}`, 30, 60_000)) {
      throw new HttpError(429, 'RATE_LIMITED', '提交过于频繁，请稍后再试');
    }
    const kind = String(ctx.body.kind || '');
    if (!KINDS.includes(kind))
      throw bad(`不支持的分配类型：仅支持 ${KINDS.map((k) => KIND_LABEL[k]).join(' / ')}`);
    const title = cleanText(ctx.body.title).trim() || KIND_LABEL[kind];
    if (title.length > 60) throw bad('标题最多 60 个字');
    const payload = ctx.body.payload;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw bad('缺少分配数据：请提交成员、支出 / 物品 / 房间等完整字段');
    }
    let spaceId = null;
    if (ctx.body.spaceId != null && ctx.body.spaceId !== '') {
      spaceId = String(ctx.body.spaceId);
      if (spaceId.length > 64) throw bad('空间标识不合法');
      assertMember(spaceId, user.id);
    }
    const cleanedPayload = cleanDeep(payload);
    const result = compute(kind, cleanedPayload);
    const id = globalThis.crypto.randomUUID();
    const now = new Date().toISOString();
    run(
      `INSERT INTO splits (id, owner_id, space_id, kind, title, payload_json, result_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      user.id,
      spaceId,
      kind,
      title,
      JSON.stringify(cleanedPayload),
      JSON.stringify(result),
      now,
      now
    );
    logEvent({ kind: 'split.create', actor: user.id, refType: 'split', refId: id, data: { kind } });
    ctx.json(201, { split: dto(get('SELECT * FROM splits WHERE id = ?', id)) });
  });

  router.get('/api/splits/:id', (ctx) => {
    const row = get('SELECT * FROM splits WHERE id = ?', ctx.params.id);
    if (!row) throw notFound('该方案不存在或已被删除');
    requireOwner(row, ctx.user);
    ctx.json(200, { split: dto(row) });
  });

  router.patch('/api/splits/:id', (ctx) => {
    const user = requireUser(ctx);
    const row = get('SELECT * FROM splits WHERE id = ?', ctx.params.id);
    if (!row) throw notFound('该方案不存在或已被删除');
    requireOwner(row, user);
    const payload = cleanDeep(ctx.body.payload || safeJsonParse(row.payload_json, {}));
    const result = compute(row.kind, payload);
    let title = row.title;
    if (ctx.body.title !== undefined) {
      const cleanedTitle = cleanText(ctx.body.title).trim();
      if (cleanedTitle.length > 60) throw bad('标题最多 60 个字');
      if (cleanedTitle) title = cleanedTitle;
    }
    run(
      'UPDATE splits SET title = ?, payload_json = ?, result_json = ?, updated_at = ? WHERE id = ?',
      title,
      JSON.stringify(payload),
      JSON.stringify(result),
      new Date().toISOString(),
      row.id
    );
    ctx.json(200, { split: dto(get('SELECT * FROM splits WHERE id = ?', row.id)) });
  });

  router.del('/api/splits/:id', (ctx) => {
    const user = requireUser(ctx);
    const row = get('SELECT * FROM splits WHERE id = ?', ctx.params.id);
    if (!row) throw notFound('该方案不存在或已被删除');
    requireOwner(row, user);
    run('DELETE FROM splits WHERE id = ?', row.id);
    ctx.json(200, { ok: true });
  });

  /** 只算不存：供编辑器实时预览。 */
  router.post('/api/splits/preview', (ctx) => {
    if (!rateLimit(`split-preview:${ctx.ip}`, 30, 60_000)) {
      throw new HttpError(429, 'RATE_LIMITED', '计算过于频繁，请稍后再试');
    }
    const kind = String(ctx.body.kind || '');
    if (!KINDS.includes(kind)) throw bad('不支持的分配类型');
    ctx.json(200, { result: compute(kind, ctx.body.payload || {}) });
  });
}

/**
 * 排班路由：求解、查看、导出 .ics。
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
import { solveSchedule } from '../engine/schedule.js';
import { assertMember } from '../service/space.js';

function requireUser(ctx) {
  if (!ctx.user) throw unauthorized('请先登录');
  return ctx.user;
}

/** 归属校验：非所有者一律按 404 处理，不泄露排班表是否存在。 */
function requireOwner(row, user) {
  if (!user) throw unauthorized('请先登录');
  if (row.owner_id !== user.id) throw notFound('该排班表不存在或已被删除');
}

function solve(payload) {
  try {
    return solveSchedule(payload);
  } catch (err) {
    throw bad(err?.message || '排班计算出错，请检查输入');
  }
}

function dto(row) {
  return {
    id: row.id,
    title: row.title,
    payload: safeJsonParse(row.payload_json, {}),
    result: safeJsonParse(row.result_json, null),
    ownerId: row.owner_id,
    spaceId: row.space_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function icsDate(dateStr) {
  const d = String(dateStr || '')
    .slice(0, 10)
    .replace(/-/g, '');
  return /^\d{8}$/.test(d) ? d : null;
}

function nextDay(dateStr) {
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return icsDate(d.toISOString());
}

function esc(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** RFC5545 折行：每行不超过 75 字节，折行处以 CRLF 加空格续行。 */
function fold(line) {
  const buf = Buffer.from(line, 'utf8');
  if (buf.length <= 75) return line;
  const parts = [];
  let start = 0;
  let limit = 75;
  while (start < buf.length) {
    let end = Math.min(start + limit, buf.length);
    // 续行边界不截断多字节 UTF-8 字符。
    while (end < buf.length && (buf[end] & 0xc0) === 0x80) end -= 1;
    parts.push(buf.subarray(start, end).toString('utf8'));
    start = end;
    limit = 74;
  }
  return parts.join('\r\n ');
}

export function register(router) {
  router.get('/api/schedules', (ctx) => {
    if (!ctx.user) {
      ctx.json(200, { items: [], nextCursor: null });
      return;
    }
    const rows = all(
      'SELECT * FROM schedules WHERE owner_id = ? ORDER BY created_at DESC LIMIT 40',
      ctx.user.id
    );
    ctx.json(200, { items: rows.map(dto), nextCursor: null });
  });

  router.post('/api/schedules', (ctx) => {
    const user = requireUser(ctx);
    if (!rateLimit(`schedule:${user.id}`, 30, 60_000)) {
      throw new HttpError(429, 'RATE_LIMITED', '提交过于频繁，请稍后再试');
    }
    const title = cleanText(ctx.body.title).trim() || '未命名排班';
    if (title.length > 60) throw bad('标题最多 60 个字');
    const payload = ctx.body.payload;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw bad('缺少排班数据：请提交时间段与成员等完整字段');
    }
    let spaceId = null;
    if (ctx.body.spaceId != null && ctx.body.spaceId !== '') {
      spaceId = String(ctx.body.spaceId);
      if (spaceId.length > 64) throw bad('空间标识不合法');
      assertMember(spaceId, user.id);
    }
    const cleanedPayload = cleanDeep(payload);
    const result = solve(cleanedPayload);
    const id = globalThis.crypto.randomUUID();
    const now = new Date().toISOString();
    run(
      `INSERT INTO schedules (id, owner_id, space_id, title, payload_json, result_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      user.id,
      spaceId,
      title,
      JSON.stringify(cleanedPayload),
      JSON.stringify(result),
      now,
      now
    );
    logEvent({ kind: 'schedule.create', actor: user.id, refType: 'schedule', refId: id });
    ctx.json(201, { schedule: dto(get('SELECT * FROM schedules WHERE id = ?', id)) });
  });

  router.get('/api/schedules/:id', (ctx) => {
    const row = get('SELECT * FROM schedules WHERE id = ?', ctx.params.id);
    if (!row) throw notFound('该排班表不存在或已被删除');
    requireOwner(row, ctx.user);
    ctx.json(200, { schedule: dto(row) });
  });

  /** 更新排班表标题与求解数据：payload 缺省沿用库内原值；标题为空保留原值。 */
  router.patch('/api/schedules/:id', (ctx) => {
    const user = requireUser(ctx);
    const row = get('SELECT * FROM schedules WHERE id = ?', ctx.params.id);
    if (!row) throw notFound('该排班表不存在或已被删除');
    requireOwner(row, user);
    const oldPayload = safeJsonParse(row.payload_json, {});
    const payload = cleanDeep(ctx.body?.payload ?? oldPayload);
    const result = solve(payload);
    let title = row.title;
    if (ctx.body?.title !== undefined) {
      const cleanedTitle = cleanText(ctx.body.title).trim();
      if (cleanedTitle.length > 60) throw bad('标题最多 60 个字');
      if (cleanedTitle) title = cleanedTitle;
    }
    run(
      'UPDATE schedules SET title = ?, payload_json = ?, result_json = ?, updated_at = ? WHERE id = ?',
      title,
      JSON.stringify(payload),
      JSON.stringify(result),
      new Date().toISOString(),
      row.id
    );
    ctx.json(200, { schedule: dto(get('SELECT * FROM schedules WHERE id = ?', row.id)) });
  });

  router.post('/api/schedules/preview', (ctx) => {
    if (!rateLimit(`schedule-preview:${ctx.ip}`, 30, 60_000)) {
      throw new HttpError(429, 'RATE_LIMITED', '计算过于频繁，请稍后再试');
    }
    ctx.json(200, { result: solve(ctx.body?.payload || {}) });
  });

  router.del('/api/schedules/:id', (ctx) => {
    const user = requireUser(ctx);
    const row = get('SELECT * FROM schedules WHERE id = ?', ctx.params.id);
    if (!row) throw notFound('该排班表不存在或已被删除');
    requireOwner(row, user);
    run('DELETE FROM schedules WHERE id = ?', row.id);
    ctx.json(200, { ok: true });
  });

  router.get('/api/schedules/:id/ics', (ctx) => {
    const row = get('SELECT * FROM schedules WHERE id = ?', ctx.params.id);
    if (!row) throw notFound('该排班表不存在或已被删除');
    requireOwner(row, ctx.user);
    const result = row.result_json
      ? safeJsonParse(row.result_json, null)
      : solve(safeJsonParse(row.payload_json, {}));
    const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Dingle//Schedules//CN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      `X-WR-CALNAME:${esc(row.title)}`
    ];
    for (const slot of result.assignments || []) {
      const start = icsDate(slot.date);
      if (!start) continue;
      for (const member of slot.memberNames || []) {
        lines.push(
          'BEGIN:VEVENT',
          `UID:${row.id}-${slot.slotId}-${encodeURIComponent(member)}@dingle`,
          `DTSTAMP:${stamp}`,
          `DTSTART;VALUE=DATE:${start}`,
          `DTEND;VALUE=DATE:${nextDay(slot.date)}`,
          `SUMMARY:${esc(`${row.title} - ${member}`)}`,
          `DESCRIPTION:${esc(slot.label || '')}`,
          'END:VEVENT'
        );
      }
    }
    lines.push('END:VCALENDAR');
    const body = lines.map(fold).join('\r\n') + '\r\n';
    const filename = encodeURIComponent(`${row.title}.ics`);
    ctx.set('Content-Disposition', `attachment; filename*=UTF-8''${filename}`);
    ctx.text(200, body, 'text/calendar; charset=utf-8');
  });
}

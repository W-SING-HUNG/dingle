/**
 * 决策服务层：读取、装配 DTO、结果计算、自动截止。
 * HTTP 路由层只做参数校验，业务都放这里，方便复用与测试。
 */
import { createHash } from 'node:crypto';
import { all, get, run, logEvent } from '../db.js';
import { ensureGuest } from '../auth.js';
import { tally } from '../engine/rank.js';
import { bad, forbidden, gone, invalidState, notFound, safeJsonParse } from '../http.js';

export const METHOD_LIST = ['single_choice', 'approval', 'ranking', 'score', 'budget', 'yes_no'];

export function isMethod(m) {
  return METHOD_LIST.includes(m);
}

/** 参与者伪名：与 decisionId 绑定，无法跨决策关联，保证匿名且可复算 */
export function pseudoId(participantId, decisionId) {
  return 'p_' + createHash('sha256').update(`${participantId}|${decisionId}`).digest('hex').slice(0, 16);
}

export function defaultSettings(_method) {
  return {
    anonymity: 'none',
    deadline: null,
    allowChange: true,
    visibility: 'link',
    liveResult: true,
    quorumPct: 0,
    threshold: 'majority',
    guestAllowed: true,
    maxPoints: 100,
    showWhoNotVoted: true
  };
}

/**
 * 匿名级别归一化。契约对外只有三档：
 * - none：名单公开，回传参与者姓名；
 * - partial：只公开票数/计数，不回传身份；
 * - full：完全匿名。
 * 'pseudo' 是历史种子数据里的旧写法，语义等同 partial，这里作为别名映射到 partial，
 * 不新增第四种对外语义；非法值回退到默认档。
 */
function normalizeAnonymity(value, fallback = 'none') {
  if (value === 'pseudo') return 'partial';
  return ['none', 'partial', 'full'].includes(value) ? value : fallback;
}

export function normalizeSettings(raw, method) {
  const base = defaultSettings(method);
  const s = { ...base, ...(raw && typeof raw === 'object' ? raw : {}) };
  // 先安全解析日期：非法字符串按 null 落库，绝不在 toISOString() 这一步抛 RangeError 500
  let deadline = null;
  if (s.deadline) {
    const parsed = Date.parse(s.deadline);
    if (!Number.isNaN(parsed)) {
      deadline = new Date(parsed).toISOString();
      // 既有口径：过去时间（留 60 秒宽限）视为不限
      if (new Date(deadline).getTime() < Date.now() - 60_000) deadline = null;
    }
  }
  const out = {
    anonymity: normalizeAnonymity(s.anonymity, base.anonymity),
    deadline,
    allowChange: Boolean(s.allowChange),
    visibility: s.visibility === 'space' ? 'space' : 'link',
    liveResult: Boolean(s.liveResult),
    quorumPct: clampNum(s.quorumPct, 0, 100, 0),
    threshold: ['majority', 'supermajority', 'unanimous'].includes(s.threshold) ? s.threshold : 'majority',
    guestAllowed: s.guestAllowed !== false,
    maxPoints: clampNum(s.maxPoints, 1, 10000, 100),
    showWhoNotVoted: s.showWhoNotVoted !== false
  };
  return out;
}

function clampNum(v, min, max, dflt) {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, n));
}

export function normalizeOptions(rawOptions, method) {
  if (method === 'yes_no') {
    return [
      { id: 'yes', label: '赞成', note: '' },
      { id: 'no', label: '反对', note: '' },
      { id: 'abstain', label: '弃权', note: '' }
    ]
      .filter((o) => {
        const labels = (rawOptions || []).map((x) => String(x?.label || ''));
        return labels.length === 0 || labels.includes(o.label);
      })
      .map((o) => {
        const found = (rawOptions || []).find((x) => String(x?.label || '') === o.label);
        return { ...o, id: found?.id || o.id };
      });
  }
  const list = Array.isArray(rawOptions) ? rawOptions : [];
  const seen = new Set();
  const seenIds = new Set();
  const out = [];
  for (const item of list) {
    const label = String(item?.label ?? '').trim();
    if (!label) continue;
    if (label.length > 60) throw bad('选项文字不能超过 60 个字');
    if (seen.has(label)) throw bad(`选项「${label}」重复了`);
    seen.add(label);
    const explicitId = item?.id ? String(item.id).slice(0, 24) : '';
    if (explicitId) {
      if (seenIds.has(explicitId)) throw bad('选项 id 重复了');
      seenIds.add(explicitId);
    }
    out.push({
      id: explicitId || `o${out.length + 1}`,
      label,
      note: String(item?.note ?? '').slice(0, 120)
    });
  }
  if (out.length < 2) throw bad('至少需要 2 个选项');
  if (out.length > 12) throw bad('最多 12 个选项');
  if (method === 'ranking' && out.length < 3) throw bad('排序投票至少需要 3 个选项');
  return out;
}

/* ---------------------------- 读取与权限 ---------------------------- */

export function loadDecisionRow(id) {
  const row = get('SELECT * FROM decisions WHERE id = ?', id);
  if (!row) throw notFound('这个决策不存在，或已被删除');
  return row;
}

export function spaceRole(spaceId, userId) {
  if (!spaceId || !userId) return null;
  const row = get('SELECT role FROM space_members WHERE space_id = ? AND user_id = ?', spaceId, userId);
  return row?.role || null;
}

export function rowSettings(row) {
  try {
    return JSON.parse(row.settings_json || '{}');
  } catch {
    return {};
  }
}

export function canViewDecision(ctx, row) {
  const settings = rowSettings(row);
  if (row.space_id && settings.visibility === 'space') {
    if (!ctx.user) return false;
    return Boolean(spaceRole(row.space_id, ctx.user.id));
  }
  return true;
}

export function canManageDecision(ctx, row) {
  if (!ctx.user) return false;
  if (row.owner_id === ctx.user.id) return true;
  if (row.space_id) {
    const role = spaceRole(row.space_id, ctx.user.id);
    return role === 'owner' || role === 'admin';
  }
  return false;
}

/* ---------------------------- 参与者 ---------------------------- */

export function participantsOf(decisionId) {
  return all('SELECT * FROM participants WHERE decision_id = ? ORDER BY joined_at ASC', decisionId);
}

export function ballotsOf(decisionId) {
  return all('SELECT * FROM ballots WHERE decision_id = ? ORDER BY created_at ASC', decisionId);
}

export function findMyParticipant(ctx, decisionId) {
  if (ctx.user) {
    const row = get(
      'SELECT * FROM participants WHERE decision_id = ? AND user_id = ?',
      decisionId,
      ctx.user.id
    );
    if (row) return row;
  }
  if (ctx.guestKey) {
    return get(
      'SELECT * FROM participants WHERE decision_id = ? AND guest_key = ?',
      decisionId,
      ctx.guestKey
    );
  }
  return null;
}

export function ensureParticipant(ctx, row, name) {
  const settings = rowSettings(row);
  // 游客必须有稳定的设备身份，否则每次加入都会变成新参与者
  if (!ctx.user && !ctx.guestKey) {
    const guest = ensureGuest(ctx, typeof name === 'string' ? name : null);
    ctx.guestKey = guest.key;
  }
  const existing = findMyParticipant(ctx, row.id);
  if (existing) {
    if (name && name !== existing.name && !ctx.user) {
      run('UPDATE participants SET name = ? WHERE id = ?', name, existing.id);
      return get('SELECT * FROM participants WHERE id = ?', existing.id);
    }
    return existing;
  }
  if (settings.visibility === 'space' && !ctx.user) {
    throw forbidden('这个决策只在空间内可见，请先登录并加入空间');
  }
  if (settings.visibility === 'space' && ctx.user && row.space_id) {
    if (!spaceRole(row.space_id, ctx.user.id)) {
      throw forbidden('你还不是这个空间的成员，无法参与投票');
    }
  }
  if (!ctx.user && settings.guestAllowed === false) {
    throw forbidden('这个决策只允许已登录用户参与');
  }
  const displayName =
    (ctx.user && ctx.user.name) ||
    (typeof name === 'string' && name.trim() ? name.trim().slice(0, 16) : null) ||
    '匿名参与者';
  const id = globalThis.crypto.randomUUID();
  run(
    'INSERT INTO participants (id, decision_id, user_id, guest_key, name, weight, joined_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id,
    row.id,
    ctx.user ? ctx.user.id : null,
    ctx.user ? null : ctx.guestKey,
    displayName,
    1,
    new Date().toISOString()
  );
  logEvent({
    kind: 'participant.join',
    actor: ctx.user?.id || ctx.guestKey,
    refType: 'decision',
    refId: row.id
  });
  return get('SELECT * FROM participants WHERE id = ?', id);
}

/* ---------------------------- 结果计算 ---------------------------- */

export function tallyInput(row) {
  const options = safeJsonParse(row.options_json, []);
  const settings = safeJsonParse(row.settings_json, {});
  const participants = participantsOf(row.id);
  const ballots = ballotsOf(row.id);
  // 票权一律等权：服务端不持久化自定义权重，参与者 weight 恒为 1
  const inputBallots = ballots.map((b) => ({
    participantId: pseudoId(b.participant_id, row.id),
    weight: 1,
    payload: safeJsonParse(b.payload_json, {})
  }));
  return {
    decisionId: row.id,
    method: row.method,
    options,
    ballots: inputBallots,
    settings: { ...settings, invited: participants.length },
    now: row.closed_at || new Date().toISOString()
  };
}

export function computeResult(row) {
  const input = tallyInput(row);
  const result = tally(input);
  const participants = participantsOf(row.id);
  if (!result.counts) result.counts = {};
  result.counts.invited = participants.length;
  result.counts.participants = participants.length;
  if (typeof result.counts.participationPct !== 'number') {
    result.counts.participationPct =
      participants.length > 0 ? Math.round((result.counts.voted / participants.length) * 1000) / 10 : 0;
  }
  return result;
}

/** 到点自动截止（惰性触发）。条件更新只有真正从 open 变为 closed 才记事件，避免重复广播。 */
export function maybeAutoClose(row) {
  if (row.status !== 'open' || !row.deadline) return row;
  if (Date.now() < Date.parse(row.deadline)) return row;
  const result = computeResult(row);
  const outcome = run(
    'UPDATE decisions SET status = ?, closed_at = ?, result_json = ? WHERE id = ? AND status = ?',
    'closed',
    row.deadline,
    JSON.stringify(result),
    row.id,
    'open'
  );
  if (outcome.changes > 0) {
    logEvent({ kind: 'decision.autoclose', refType: 'decision', refId: row.id });
  }
  return get('SELECT * FROM decisions WHERE id = ?', row.id) || row;
}

/* ---------------------------- DTO ---------------------------- */

/**
 * 批量预取一组决策的参与者、选票、所有者、空间名与本人参与记录，
 * 供列表接口一次性装配 DTO，避免逐条决策回查库（N+1）。
 */
export function bulkExtras(rows, ctx) {
  const extras = new Map(
    rows.map((r) => [
      r.id,
      {
        participants: [],
        ballots: [],
        owner: null,
        spaceName: null,
        myParticipant: null,
        myBallot: null
      }
    ])
  );
  if (!rows.length) return extras;
  const ids = rows.map((r) => r.id);
  const ph = ids.map(() => '?').join(',');
  for (const p of all(
    `SELECT * FROM participants WHERE decision_id IN (${ph}) ORDER BY decision_id, joined_at ASC`,
    ...ids
  )) {
    extras.get(p.decision_id)?.participants.push(p);
  }
  for (const b of all(
    `SELECT * FROM ballots WHERE decision_id IN (${ph}) ORDER BY decision_id, created_at ASC`,
    ...ids
  )) {
    extras.get(b.decision_id)?.ballots.push(b);
  }
  const ownerIds = [...new Set(rows.map((r) => r.owner_id))];
  const phOwner = ownerIds.map(() => '?').join(',');
  for (const u of all(`SELECT id, name, avatar FROM users WHERE id IN (${phOwner})`, ...ownerIds)) {
    for (const r of rows) if (r.owner_id === u.id) extras.get(r.id).owner = u;
  }
  const spaceIds = [...new Set(rows.map((r) => r.space_id).filter(Boolean))];
  if (spaceIds.length) {
    const phSpace = spaceIds.map(() => '?').join(',');
    for (const s of all(`SELECT id, name FROM spaces WHERE id IN (${phSpace})`, ...spaceIds)) {
      for (const r of rows) if (r.space_id === s.id) extras.get(r.id).spaceName = s.name;
    }
  }
  const mine = ctx.user
    ? all(`SELECT * FROM participants WHERE decision_id IN (${ph}) AND user_id = ?`, ...ids, ctx.user.id)
    : ctx.guestKey
      ? all(`SELECT * FROM participants WHERE decision_id IN (${ph}) AND guest_key = ?`, ...ids, ctx.guestKey)
      : [];
  for (const p of mine) {
    const e = extras.get(p.decision_id);
    if (!e) continue;
    e.myParticipant = p;
    e.myBallot = get(
      'SELECT * FROM ballots WHERE decision_id = ? AND participant_id = ?',
      p.decision_id,
      p.id
    );
  }
  return extras;
}

export function decisionDto(ctx, rawRow, { withResult = true, participantsPublic = true } = {}, extras) {
  const row = maybeAutoClose(rawRow);
  // 读取侧按不可信历史数据处理：损坏 JSON 行回退到空结构，不抛裸 TypeError 拖垮详情 / 概览
  const options = safeJsonParse(row.options_json, []);
  const settings = rowSettings(row);
  const e = extras?.get(row.id);
  const participants = e?.participants ?? participantsOf(row.id);
  const ballots = e?.ballots ?? ballotsOf(row.id);
  const votedSet = new Set(ballots.map((b) => b.participant_id));
  const mine = e?.myParticipant ?? findMyParticipant(ctx, row.id);
  const myBallot =
    e?.myBallot ??
    (mine
      ? get('SELECT * FROM ballots WHERE decision_id = ? AND participant_id = ?', row.id, mine.id)
      : null);

  let spaceName = e?.spaceName ?? null;
  if (!e && row.space_id) {
    const sp = get('SELECT name FROM spaces WHERE id = ?', row.space_id);
    spaceName = sp?.name || null;
  }
  const owner = e?.owner ?? get('SELECT id, name, avatar FROM users WHERE id = ?', row.owner_id);

  let result = null;
  if (withResult) {
    if (row.status === 'closed' && row.result_json) {
      result = safeJsonParse(row.result_json, null);
    } else if (settings.liveResult && row.status === 'open') {
      try {
        result = computeResult(row);
      } catch {
        result = null;
      }
    }
  }

  // 读取侧同样归一化：兼容库里历史写入的 'pseudo'（别名 partial），避免旧值按未定义语义处理
  settings.anonymity = normalizeAnonymity(settings.anonymity, 'none');
  const showNames = participantsPublic && settings.anonymity === 'none';
  const dto = {
    id: row.id,
    spaceId: row.space_id,
    spaceName,
    title: row.title,
    description: row.description,
    method: row.method,
    options,
    settings,
    status: row.status,
    owner: owner ? { id: owner.id, name: owner.name, avatar: owner.avatar } : null,
    createdAt: row.created_at,
    closedAt: row.closed_at,
    deadline: row.deadline,
    participantCount: participants.length,
    invitedCount: participants.length,
    votedCount: ballots.length,
    participationPct:
      participants.length > 0 ? Math.round((ballots.length / participants.length) * 1000) / 10 : 0,
    myParticipant: mine
      ? { id: mine.id, name: mine.name, weight: mine.weight, hasVoted: Boolean(myBallot) }
      : null,
    myBallot: myBallot
      ? {
          participantId: mine.id,
          payload: safeJsonParse(myBallot.payload_json, {}),
          revision: myBallot.revision,
          updatedAt: myBallot.updated_at
        }
      : null,
    canManage: canManageDecision(ctx, row),
    result,
    shareUrl: `/d/${row.id}`,
    participants: showNames
      ? participants.map((p) => ({
          id: pseudoId(p.id, row.id),
          name: p.name,
          hasVoted: votedSet.has(p.id),
          joinedAt: p.joined_at
        }))
      : null,
    // 开启「不公开未投票名单」时未投票人数不下发
    notVotedCount: settings.showWhoNotVoted === false ? null : participants.length - ballots.length
  };
  return dto;
}

// 链接可见判定：结构化读取 settings.visibility；损坏 / 缺失 JSON 按默认 link 容错
const LINK_VISIBLE = `CASE WHEN json_valid(d.settings_json)
  THEN COALESCE(json_extract(d.settings_json, '$.visibility'), 'link')
  ELSE 'link' END = 'link'`;

export function listDecisions(ctx, { spaceId, status, mine, limit = 50 } = {}) {
  const params = [];
  let sql = `SELECT d.* FROM decisions d`;
  const where = [];
  if (spaceId) {
    where.push('d.space_id = ?');
    params.push(spaceId);
  }
  if (status) {
    where.push('d.status = ?');
    params.push(status);
  }
  if (mine && ctx.user) {
    sql += ' LEFT JOIN participants p ON p.decision_id = d.id AND p.user_id = ?';
    params.unshift(ctx.user.id);
    where.push('(d.owner_id = ? OR p.id IS NOT NULL)');
    params.push(ctx.user.id);
  } else if (ctx.user) {
    where.push(
      `(d.owner_id = ? OR d.space_id IN (SELECT space_id FROM space_members WHERE user_id = ?) OR ${LINK_VISIBLE})`
    );
    params.push(ctx.user.id, ctx.user.id);
  } else {
    where.push(LINK_VISIBLE);
  }
  if (where.length) sql += ' WHERE ' + where.join(' AND ');
  sql += ' ORDER BY d.created_at DESC LIMIT ?';
  params.push(Math.min(100, Math.max(1, Number(limit) || 50)));
  try {
    const rows = all(sql, ...params);
    const extras = bulkExtras(rows, ctx);
    const items = [];
    for (const r of rows) {
      try {
        items.push(decisionDto(ctx, r, { withResult: false }, extras));
      } catch (error) {
        // 单条坏行跳过并留痕：不让一条脏数据拖垮整个列表
        console.error(`[decisions] 跳过损坏决策行 ${r.id}`, error);
      }
    }
    return items;
  } catch (error) {
    console.error('[decisions] 列表查询失败', error);
    return [];
  }
}

export function ensureOpen(row) {
  if (row.status === 'closed') throw invalidState('这个决策已经结束了');
  if (row.status === 'canceled') throw invalidState('这个决策已被取消');
  if (row.deadline && Date.now() > Date.parse(row.deadline)) {
    // 契约口径：已截止 410 GONE
    throw gone('已经到截止时间了');
  }
}

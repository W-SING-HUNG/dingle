/**
 * 决策服务层：读取、装配 DTO、结果计算、自动截止。
 * HTTP 路由层只做参数校验，业务规则集中在本服务层，供路由与测试复用。
 */
import { createHash } from 'node:crypto';
import { all, get, run, logEvent } from '../db.js';
import { ensureGuest } from '../auth.js';
import { tally } from '../engine/rank.js';
import {
  HttpError,
  bad,
  cleanText,
  conflict,
  forbidden,
  gone,
  invalidState,
  notFound,
  safeJsonParse
} from '../http.js';

export const METHOD_LIST = ['single_choice', 'approval', 'ranking', 'score', 'budget', 'yes_no'];

/** 单决策参与者硬上限，超限拒绝加入且不落库。 */
export const MAX_PARTICIPANTS_PER_DECISION = 200;

/**
 * 判断投票方法是否受支持。
 * @param {string} m 方法标识
 * @returns {boolean}
 */
export function isMethod(m) {
  return METHOD_LIST.includes(m);
}

/**
 * 参与者伪名：与 decisionId 绑定，无法跨决策关联，保证匿名且可复算。
 * @param {string} participantId 参与者标识
 * @param {string} decisionId 决策标识
 * @returns {string} `p_` 前缀的 16 位十六进制伪名
 */
export function pseudoId(participantId, decisionId) {
  return 'p_' + createHash('sha256').update(`${participantId}|${decisionId}`).digest('hex').slice(0, 16);
}

/**
 * 决策默认设置。
 * @param {string} [_method] 投票方法，预留参数
 * @returns {object} 默认设置对象
 */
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
 * 'pseudo' 为 partial 的兼容别名，对外不新增第四档；非法值回退默认档。
 */
function normalizeAnonymity(value, fallback = 'none') {
  if (value === 'pseudo') return 'partial';
  return ['none', 'partial', 'full'].includes(value) ? value : fallback;
}

/**
 * 归一化决策设置：合并默认值、解析截止时间、裁剪非法枚举与数值范围；非法日期按 null 落库。
 * @param {unknown} raw 原始设置
 * @param {string} method 投票方法
 * @returns {object} 归一化后的设置
 */
export function normalizeSettings(raw, method) {
  const base = defaultSettings(method);
  const s = { ...base, ...(raw && typeof raw === 'object' ? raw : {}) };
  // 先安全解析日期：非法字符串按 null 落库，避免在 toISOString() 阶段抛 RangeError 500。
  let deadline = null;
  if (s.deadline) {
    const parsed = Date.parse(s.deadline);
    if (!Number.isNaN(parsed)) {
      deadline = new Date(parsed).toISOString();
      // 截止时间已过但在 60 秒宽限内的，视为不限时。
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

/**
 * 归一化选项列表：清洗文本、去重、校验数量与长度。
 * @param {Array<object>} rawOptions 原始选项
 * @param {string} method 投票方法
 * @returns {Array<{ id: string, label: string, note: string }>}
 */
export function normalizeOptions(rawOptions, method) {
  if (method === 'yes_no') {
    return [
      { id: 'yes', label: '赞成', note: '' },
      { id: 'no', label: '反对', note: '' },
      { id: 'abstain', label: '弃权', note: '' }
    ]
      .filter((o) => {
        const labels = (rawOptions || []).map((x) => cleanText(x?.label));
        return labels.length === 0 || labels.includes(o.label);
      })
      .map((o) => {
        const found = (rawOptions || []).find((x) => cleanText(x?.label) === o.label);
        return { ...o, id: found?.id || o.id };
      });
  }
  const list = Array.isArray(rawOptions) ? rawOptions : [];
  const seen = new Set();
  const seenIds = new Set();
  const out = [];
  for (const item of list) {
    const label = cleanText(item?.label).trim();
    if (!label) continue;
    if (label.length > 60) throw bad('选项文字不能超过 60 个字');
    if (seen.has(label)) throw bad(`选项「${label}」重复`);
    seen.add(label);
    const explicitId = item?.id ? String(item.id).slice(0, 24) : '';
    if (explicitId) {
      if (seenIds.has(explicitId)) throw bad('选项标识重复，请重新生成');
      seenIds.add(explicitId);
    }
    out.push({
      id: explicitId || `o${out.length + 1}`,
      label,
      note: cleanText(item?.note).slice(0, 120)
    });
  }
  if (out.length < 2) throw bad('至少需要 2 个选项');
  if (out.length > 12) throw bad('最多 12 个选项');
  if (method === 'ranking' && out.length < 3) throw bad('排序投票至少需要 3 个选项');
  return out;
}

/* ---------------------------- 读取与权限 ---------------------------- */

/**
 * 按标识读取决策行；不存在抛 404。
 * @param {string} id 决策标识
 * @returns {object} 决策行
 */
export function loadDecisionRow(id) {
  const row = get('SELECT * FROM decisions WHERE id = ?', id);
  if (!row) throw notFound('该决策不存在或已被删除');
  return row;
}

/**
 * 查询用户在空间内的角色；非成员返回 null。
 * @param {string} spaceId 空间标识
 * @param {string} userId 用户标识
 * @returns {'owner' | 'admin' | 'member' | null}
 */
export function spaceRole(spaceId, userId) {
  if (!spaceId || !userId) return null;
  const row = get('SELECT role FROM space_members WHERE space_id = ? AND user_id = ?', spaceId, userId);
  return row?.role || null;
}

/**
 * 合并库内 settings_json；损坏 JSON 回退空结构。
 * @param {object} row 决策行
 * @returns {object} 设置
 */
export function rowSettings(row) {
  try {
    return JSON.parse(row.settings_json || '{}');
  } catch {
    return {};
  }
}

/**
 * 判断当前上下文是否可读该决策。
 * @param {object} ctx 请求上下文
 * @param {object} row 决策行
 * @returns {boolean}
 */
export function canViewDecision(ctx, row) {
  const settings = rowSettings(row);
  if (row.space_id && settings.visibility === 'space') {
    if (!ctx.user) return false;
    return Boolean(spaceRole(row.space_id, ctx.user.id));
  }
  return true;
}

/**
 * 判断当前上下文是否为决策管理者（创建者或空间 owner / admin）。
 * @param {object} ctx 请求上下文
 * @param {object} row 决策行
 * @returns {boolean}
 */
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

/**
 * 读取决策的参与者列表。
 * @param {string} decisionId 决策标识
 * @returns {object[]}
 */
export function participantsOf(decisionId) {
  return all('SELECT * FROM participants WHERE decision_id = ? ORDER BY joined_at ASC', decisionId);
}

/**
 * 读取决策的选票列表。
 * @param {string} decisionId 决策标识
 * @returns {object[]}
 */
export function ballotsOf(decisionId) {
  return all('SELECT * FROM ballots WHERE decision_id = ? ORDER BY created_at ASC', decisionId);
}

/**
 * 查找当前上下文在决策内的参与者记录；登录用户按 user_id，游客按 guest_key。
 * @param {object} ctx 请求上下文
 * @param {string} decisionId 决策标识
 * @returns {object | null}
 */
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

/**
 * 确保当前上下文在决策内已有参与者记录；不存在则按可见性与人数上限校验后新建。
 * 并发加入撞唯一索引时回查已存在的记录返回，不重复插入、不重复记事件。
 * @param {object} ctx 请求上下文
 * @param {object} row 决策行
 * @param {string} [name] 游客展示名
 * @returns {object} 参与者行
 */
export function ensureParticipant(ctx, row, name) {
  const settings = rowSettings(row);
  // 游客必须有稳定的设备身份，否则每次加入都会生成新参与者。
  if (!ctx.user && !ctx.guestKey) {
    const guest = ensureGuest(ctx, typeof name === 'string' ? name : null);
    ctx.guestKey = guest.key;
  }
  const existing = findMyParticipant(ctx, row.id);
  if (existing) {
    if (name && name !== existing.name && !ctx.user) {
      run('UPDATE participants SET name = ? WHERE id = ?', cleanText(name).trim().slice(0, 16), existing.id);
      return get('SELECT * FROM participants WHERE id = ?', existing.id);
    }
    return existing;
  }
  if (settings.visibility === 'space' && !ctx.user) {
    throw forbidden('该决策仅空间成员可见，请先登录并加入空间');
  }
  if (settings.visibility === 'space' && ctx.user && row.space_id) {
    if (!spaceRole(row.space_id, ctx.user.id)) {
      throw forbidden('当前账号不是该空间成员，无法参与投票');
    }
  }
  if (!ctx.user && settings.guestAllowed === false) {
    throw forbidden('该决策仅允许已登录用户参与');
  }
  const currentCount = get('SELECT COUNT(*) AS c FROM participants WHERE decision_id = ?', row.id).c;
  if (currentCount >= MAX_PARTICIPANTS_PER_DECISION) {
    throw conflict('该决策参与者人数已达上限');
  }
  const cleanedName = typeof name === 'string' ? cleanText(name).trim() : '';
  const displayName = (ctx.user && ctx.user.name) || cleanedName.slice(0, 16) || '匿名参与者';
  const id = globalThis.crypto.randomUUID();
  try {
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
  } catch (error) {
    if (/UNIQUE constraint/i.test(String(error?.message || ''))) {
      const raced = findMyParticipant(ctx, row.id);
      if (raced) return raced;
    }
    throw error;
  }
  logEvent({
    kind: 'participant.join',
    actor: ctx.user?.id || ctx.guestKey,
    refType: 'decision',
    refId: row.id
  });
  return get('SELECT * FROM participants WHERE id = ?', id);
}

/* ---------------------------- 结果计算 ---------------------------- */

/**
 * 装配计票输入：读取选项、设置、参与者与选票，票权恒为 1，受邀人数取参与者总数。
 * @param {object} row decisions 表行
 * @returns {object} tally() 入参
 */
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

/**
 * 计算决策结果：装配计票输入、调用引擎 tally，并补齐参与率等计数口径。
 * @param {object} row decisions 表行
 * @returns {object} 结果对象
 */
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

/**
 * 到点自动截止（惰性触发）。条件更新只有真正从 open 变为 closed 才记事件，避免重复广播。
 * @param {object} row 决策记录
 * @returns {object} 更新前或更新后的决策记录
 */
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

/**
 * 装配决策对外 DTO：选项、参与者、选票、结果摘要与本人参与状态。
 * @param {object} ctx 请求上下文
 * @param {object} rawRow decisions 表行
 * @param {{ withResult?: boolean, participantsPublic?: boolean }} [opts] 是否附带结果与参与者名单
 * @param {object} [extras] bulkExtras 批量预取的关联数据
 * @returns {object} 决策 DTO
 */
export function decisionDto(ctx, rawRow, { withResult = true, participantsPublic = true } = {}, extras) {
  const row = maybeAutoClose(rawRow);
  // 读取侧按不可信 JSON 文本处理：损坏行回退空结构，避免抛裸 TypeError 拖垮详情 / 概览。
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

  // 读取侧归一化匿名级别：将别名 'pseudo' 映射为 partial，避免按未定义语义处理。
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

/**
 * 按条件列出当前上下文可见的决策。
 * @param {object} ctx 请求上下文
 * @param {{ spaceId?: string, status?: string, mine?: boolean, limit?: number }} [opts] 过滤与分页条件
 * @returns {object[]} 决策 DTO 列表；SQL 错误抛 500
 */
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
        // 单条损坏行跳过并留痕：避免一条异常数据拖垮整个列表
        console.error(`[decisions] 跳过损坏决策行 ${r.id}`, error);
      }
    }
    return items;
  } catch (error) {
    console.error('[decisions] 列表查询失败', error);
    throw new HttpError(500, 'INTERNAL', '决策列表读取失败');
  }
}

/**
 * 校验决策处于可参与的开放状态；已结束 / 已取消 / 已截止分别抛对应状态码。
 * @param {object} row 决策记录
 * @throws {HttpError} 已结束或已取消抛 422，已截止抛 410
 */
export function ensureOpen(row) {
  if (row.status === 'closed') throw invalidState('该决策已结束');
  if (row.status === 'canceled') throw invalidState('该决策已被取消');
  if (row.deadline && Date.now() > Date.parse(row.deadline)) {
    // 契约口径：已截止返回 410 GONE。
    throw gone('已过截止时间，投票通道已关闭');
  }
}

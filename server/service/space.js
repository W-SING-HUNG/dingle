/**
 * 空间服务：成员、权限、统计、DTO。
 */
import { all, get, run, tx } from '../db.js';
import { bad, forbidden, notFound } from '../http.js';
import { randomBytes } from 'node:crypto';

export const PURPOSES = ['dorm', 'family', 'club', 'team', 'class', 'other'];
export const PURPOSE_LABEL = {
  dorm: '宿舍',
  family: '家庭',
  club: '社团',
  team: '团队',
  class: '班级',
  other: '其他'
};

/**
 * 查询用户在空间内的角色；未登录或非成员返回 null。
 * @param {string} spaceId 空间标识
 * @param {string} [userId] 用户标识
 * @returns {'owner' | 'admin' | 'member' | null}
 */
export function memberRole(spaceId, userId) {
  if (!userId) return null;
  return (
    get('SELECT role FROM space_members WHERE space_id = ? AND user_id = ?', spaceId, userId)?.role || null
  );
}

/**
 * 按标识读取空间行；不存在抛 404。
 * @param {string} id 空间标识
 * @returns {object} 空间行
 */
export function loadSpaceRow(id) {
  const row = get('SELECT * FROM spaces WHERE id = ?', id);
  if (!row) throw notFound('该空间不存在或已被删除');
  return row;
}

/**
 * 校验成员身份；needManage 时要求 owner 或 admin，否则抛 403。
 * @param {string} spaceId 空间标识
 * @param {string} userId 用户标识
 * @param {{ needManage?: boolean }} [opts]
 * @returns {'owner' | 'admin' | 'member'}
 */
export function assertMember(spaceId, userId, { needManage = false } = {}) {
  const role = memberRole(spaceId, userId);
  if (!role) throw forbidden('当前账号不是该空间成员');
  if (needManage && role !== 'owner' && role !== 'admin') throw forbidden('仅管理员可调整成员角色');
  return role;
}

/**
 * 汇总空间统计：决策数、平均 / 中位解决时长、方法分布、参与率与成员参与记录。
 * @param {string} spaceId 空间标识
 * @returns {object} 统计对象
 */
export function spaceStats(spaceId) {
  const rows = all(
    'SELECT status, created_at, closed_at, settings_json FROM decisions WHERE space_id = ?',
    spaceId
  );
  const closed = rows.filter((r) => r.status === 'closed' && r.closed_at);
  const hours = closed
    .map((r) => (Date.parse(r.closed_at) - Date.parse(r.created_at)) / 3_600_000)
    .filter((h) => Number.isFinite(h) && h >= 0)
    .sort((a, b) => a - b);
  const median = hours.length
    ? hours.length % 2
      ? hours[(hours.length - 1) / 2]
      : (hours[hours.length / 2 - 1] + hours[hours.length / 2]) / 2
    : 0;

  const methodRows = all(
    'SELECT method, COUNT(*) AS c FROM decisions WHERE space_id = ? GROUP BY method',
    spaceId
  );
  const methodMix = {};
  for (const r of methodRows) methodMix[r.method] = r.c;

  const part = get(
    `SELECT
       (SELECT COUNT(*) FROM participants p JOIN decisions d ON d.id = p.decision_id WHERE d.space_id = ?) AS invited,
       (SELECT COUNT(*) FROM ballots b JOIN decisions d ON d.id = b.decision_id WHERE d.space_id = ?) AS voted`,
    spaceId,
    spaceId
  );
  const participationPct = part && part.invited > 0 ? Math.round((part.voted / part.invited) * 1000) / 10 : 0;

  // decisionsJoined 只统计本空间内的参与记录，成员在其他空间 / 个人决策的参与数不计入。
  const members = all(
    `SELECT u.id, u.name, u.avatar, m.role, m.joined_at,
       (SELECT COUNT(*) FROM participants p JOIN decisions d ON d.id = p.decision_id
         WHERE p.user_id = u.id AND d.space_id = ?) AS decisions_joined
     FROM space_members m JOIN users u ON u.id = m.user_id
     WHERE m.space_id = ? ORDER BY (m.role = 'owner') DESC, m.joined_at ASC`,
    spaceId,
    spaceId
  );

  return {
    decisions: rows.length,
    closed: closed.length,
    open: rows.filter((r) => r.status === 'open').length,
    medianResolveHours: Math.round(median * 10) / 10,
    participationPct,
    methodMix,
    members: members.map((m) => ({
      id: m.id,
      name: m.name,
      avatar: m.avatar,
      role: m.role,
      joinedAt: m.joined_at,
      decisionsJoined: m.decisions_joined
    }))
  };
}

/**
 * 批量统计一组空间的成员数、决策数、开放决策数与最近活跃时间，单次查询返回，避免列表逐行 COUNT。
 * @param {string[]} spaceIds 空间标识列表
 * @returns {Map<string, { memberCount: number, decisionCount: number, openDecisionCount: number, lastActiveAt: string | null }>}
 */
export function batchSpaceStats(spaceIds) {
  const stats = new Map();
  if (!spaceIds.length) return stats;
  const ph = spaceIds.map(() => '?').join(',');
  const rows = all(
    `SELECT s.id,
       (SELECT COUNT(*) FROM space_members m WHERE m.space_id = s.id) AS member_count,
       (SELECT COUNT(*) FROM decisions d WHERE d.space_id = s.id) AS decision_count,
       (SELECT COUNT(*) FROM decisions d WHERE d.space_id = s.id AND d.status = 'open') AS open_count,
       (SELECT MAX(d.created_at) FROM decisions d WHERE d.space_id = s.id) AS last_active
     FROM spaces s WHERE s.id IN (${ph})`,
    ...spaceIds
  );
  for (const r of rows) {
    stats.set(r.id, {
      memberCount: r.member_count,
      decisionCount: r.decision_count,
      openDecisionCount: r.open_count,
      lastActiveAt: r.last_active
    });
  }
  return stats;
}

/**
 * 装配空间 DTO；stats 为列表批量预取的统计结果，缺省时回退逐行查询。
 * @param {object} row 空间行
 * @param {string | null} userId 当前用户标识
 * @param {{ withDetail?: boolean, stats?: object }} [opts]
 * @returns {object} 空间 DTO
 */
export function spaceDto(row, userId, { withDetail = false, stats } = {}) {
  const role = memberRole(row.id, userId);
  const memberCount =
    stats?.memberCount ?? get('SELECT COUNT(*) AS c FROM space_members WHERE space_id = ?', row.id).c;
  const decisionCount =
    stats?.decisionCount ?? get('SELECT COUNT(*) AS c FROM decisions WHERE space_id = ?', row.id).c;
  const openCount =
    stats?.openDecisionCount ??
    get("SELECT COUNT(*) AS c FROM decisions WHERE space_id = ? AND status = 'open'", row.id).c;
  const last =
    stats?.lastActiveAt ||
    get('SELECT created_at FROM decisions WHERE space_id = ? ORDER BY created_at DESC LIMIT 1', row.id)
      ?.created_at;
  const dto = {
    id: row.id,
    name: row.name,
    purpose: row.purpose,
    purposeLabel: PURPOSE_LABEL[row.purpose] || '其他',
    role,
    memberCount,
    decisionCount,
    openDecisionCount: openCount,
    createdAt: row.created_at,
    lastActiveAt: last || row.created_at
  };
  if (withDetail) {
    const detail = spaceStats(row.id);
    dto.members = detail.members;
    dto.stats = {
      decisions: detail.decisions,
      open: detail.open,
      closed: detail.closed,
      medianResolveHours: detail.medianResolveHours,
      participationPct: detail.participationPct,
      topMethods: detail.methodMix
    };
    dto.canManage = role === 'owner' || role === 'admin';
    dto.ownerId = row.owner_id;
  }
  return dto;
}

/**
 * 生成空间邀请码并写入库；撞唯一键时换码重试。
 * @param {string} spaceId 空间标识
 * @param {string} userId 创建者标识
 * @param {{ maxUses?: number, ttlHours?: number }} [opts] 可用次数上限与有效期（小时）
 * @returns {{ code: string, url: string, expiresAt: string }}
 */
export function createInvite(spaceId, userId, { maxUses = 0, ttlHours = 168 } = {}) {
  const maxUsesNum = Number(maxUses);
  if (!Number.isInteger(maxUsesNum) || maxUsesNum < 0 || maxUsesNum > 1000) {
    throw bad('邀请码可用次数需为 0–1000 的整数（0 表示不限）');
  }
  const ttlNum = Number(ttlHours);
  if (!Number.isInteger(ttlNum) || ttlNum < 1 || ttlNum > 720) {
    throw bad('邀请码有效期需为 1–720 小时');
  }
  const now = new Date();
  const expires = new Date(now.getTime() + ttlNum * 3_600_000).toISOString();
  // 邀请码撞唯一约束时换新码重试，最多 5 次；非唯一约束错误直接抛出。
  const MAX_RETRY = 5;
  let code;
  for (let attempt = 0; attempt < MAX_RETRY; attempt += 1) {
    code = 'J' + randomBytes(6).toString('hex').toUpperCase();
    try {
      run(
        'INSERT INTO invites (code, space_id, created_by, created_at, expires_at, max_uses, uses) VALUES (?, ?, ?, ?, ?, ?, 0)',
        code,
        spaceId,
        userId,
        now.toISOString(),
        expires,
        maxUsesNum
      );
      return { code, url: `/join/${code}`, expiresAt: expires };
    } catch (err) {
      const collision = /UNIQUE constraint/i.test(String(err?.message || ''));
      if (!collision || attempt === MAX_RETRY - 1) throw err;
    }
  }
  return { code, url: `/join/${code}`, expiresAt: expires };
}

/**
 * 凭邀请码加入空间；已是成员幂等返回。
 * @param {string} code 邀请码
 * @param {string} userId 加入用户标识
 * @returns {{ row: object, joined: boolean }}
 */
export function joinByCode(code, userId) {
  const inv = get(
    'SELECT * FROM invites WHERE code = ?',
    String(code || '')
      .trim()
      .toUpperCase()
  );
  if (!inv) throw notFound('邀请码无效');
  if (inv.expires_at && Date.parse(inv.expires_at) < Date.now()) {
    throw forbidden('邀请码已过期');
  }
  const row = loadSpaceRow(inv.space_id);
  // 幂等：已是成员直接返回，不重复计数、不重复记事件。
  if (memberRole(row.id, userId)) return { row, joined: false };
  return tx(() => {
    // 条件更新：max_uses=0 不限，否则 uses < max_uses 才放行；影响行数为 0 表示已用尽，杜绝超发。
    const outcome = run(
      'UPDATE invites SET uses = uses + 1 WHERE code = ? AND (max_uses = 0 OR uses < max_uses)',
      inv.code
    );
    if (outcome.changes === 0) throw forbidden('邀请码已用尽');
    run(
      'INSERT INTO space_members (space_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)',
      row.id,
      userId,
      'member',
      new Date().toISOString()
    );
    return { row, joined: true };
  });
}

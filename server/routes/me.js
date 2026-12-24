/**
 * 个人工作台聚合数据 + 本人数据导出 / 账号注销。
 */
import { all, get, run, tx } from '../db.js';
import { HttpError, rateLimit, unauthorized, safeJsonParse } from '../http.js';
import { publicUser } from '../auth.js';
import { decisionDto, listDecisions } from '../service/decision.js';
import { spaceDto } from '../service/space.js';

const ACTION_LABEL = {
  'decision.create': '创建决策',
  'decision.close': '结束决策',
  'decision.autoclose': '决策到点自动结束',
  'ballot.cast': '提交一票',
  'participant.join': '加入决策',
  'space.create': '创建空间',
  'space.join': '加入空间',
  'space.invite': '生成邀请码',
  'split.create': '创建分配方案',
  'schedule.create': '创建排班表',
  'user.register': '注册账号',
  'user.login': '登录账号'
};

export function register(router) {
  router.get('/api/me/overview', (ctx) => {
    if (!ctx.user) throw unauthorized('请先登录');
    const uid = ctx.user.id;

    const spaces = all(
      `SELECT s.* FROM spaces s JOIN space_members m ON m.space_id = s.id
        WHERE m.user_id = ? ORDER BY s.created_at DESC LIMIT 6`,
      uid
    ).map((r) => spaceDto(r, uid));

    const openRows = all(
      `SELECT DISTINCT d.* FROM decisions d
        LEFT JOIN participants p ON p.decision_id = d.id AND p.user_id = ?
        LEFT JOIN space_members sm ON sm.space_id = d.space_id AND sm.user_id = ?
        WHERE d.status = 'open' AND (d.owner_id = ? OR p.id IS NOT NULL OR sm.user_id IS NOT NULL)
        ORDER BY d.created_at DESC LIMIT 8`,
      uid,
      uid,
      uid
    );

    const pendingRows = all(
      `SELECT d.* FROM decisions d
        JOIN participants p ON p.decision_id = d.id AND p.user_id = ?
        LEFT JOIN ballots b ON b.decision_id = d.id AND b.participant_id = p.id
        WHERE d.status = 'open' AND b.id IS NULL
        ORDER BY d.created_at DESC LIMIT 5`,
      uid
    );

    const created = get('SELECT COUNT(*) AS c FROM decisions WHERE owner_id = ?', uid).c;
    const votes = get(
      'SELECT COUNT(*) AS c FROM ballots b JOIN participants p ON p.id = b.participant_id WHERE p.user_id = ?',
      uid
    ).c;
    const closedMine = all(
      "SELECT created_at, closed_at FROM decisions WHERE owner_id = ? AND status = 'closed' AND closed_at IS NOT NULL",
      uid
    );
    const hours = closedMine
      .map((r) => (Date.parse(r.closed_at) - Date.parse(r.created_at)) / 3_600_000)
      .filter((h) => Number.isFinite(h) && h >= 0);
    const avgHours = hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : 0;

    const events = all(
      `SELECT e.*,
           CASE
             WHEN e.ref_type = 'decision' THEN d.title
             WHEN e.ref_type IN ('split', 'assign', 'rent') THEN sp.title
             WHEN e.ref_type = 'schedule' THEN sc.title
             WHEN e.ref_type = 'space' THEN s.name
             ELSE NULL
           END AS target_title
        FROM events e
        LEFT JOIN decisions d ON e.ref_type = 'decision' AND d.id = e.ref_id
        LEFT JOIN splits sp ON e.ref_type IN ('split', 'assign', 'rent') AND sp.id = e.ref_id
        LEFT JOIN schedules sc ON e.ref_type = 'schedule' AND sc.id = e.ref_id
        LEFT JOIN spaces s ON e.ref_type = 'space' AND s.id = e.ref_id
        WHERE e.actor = ? OR e.ref_id IN (SELECT id FROM decisions WHERE owner_id = ?)
        ORDER BY e.id DESC LIMIT 12`,
      uid,
      uid
    );

    ctx.json(200, {
      openDecisions: openRows.map((r) => decisionDto(ctx, r, { withResult: false })),
      pendingDecisions: pendingRows.map((r) => decisionDto(ctx, r, { withResult: false })),
      recentSpaces: spaces,
      stats: {
        decisionsCreated: created,
        votesCast: votes,
        spaces: spaces.length,
        avgResolveHours: Math.round(avgHours * 10) / 10
      },
      activity: events.map((e) => ({
        id: e.id,
        kind: e.kind,
        label: ACTION_LABEL[e.kind] || e.kind,
        refType: e.ref_type,
        refId: e.ref_id,
        title: e.target_title || null,
        at: e.at
      }))
    });
  });

  router.get('/api/me/decisions', (ctx) => {
    if (!ctx.user) throw unauthorized('请先登录');
    const items = listDecisions(ctx, { mine: true, limit: ctx.query.limit });
    ctx.json(200, { items, nextCursor: null });
  });

  /** 导出本人全部数据（PIPL 可携带权）：不含口令散列与他人选票明细。 */
  router.post('/api/me/export', (ctx) => {
    if (!ctx.user) throw unauthorized('请先登录');
    const uid = ctx.user.id;
    if (!rateLimit(`me-export:${uid}`, 10, 60_000)) {
      throw new HttpError(429, 'RATE_LIMITED', '导出过于频繁，请稍后再试');
    }

    const spaces = all(
      `SELECT s.* FROM spaces s JOIN space_members m ON m.space_id = s.id
        WHERE m.user_id = ? ORDER BY s.created_at DESC`,
      uid
    );
    const ownedDecisions = all('SELECT * FROM decisions WHERE owner_id = ? ORDER BY created_at DESC', uid);
    const myParticipants = all('SELECT * FROM participants WHERE user_id = ?', uid);
    const myParticipantIds = myParticipants.map((p) => p.id);
    const myBallots = myParticipantIds.length
      ? all(
          `SELECT b.* FROM ballots b WHERE b.participant_id IN (${myParticipantIds
            .map(() => '?')
            .join(',')})`,
          ...myParticipantIds
        )
      : [];
    const splits = all('SELECT * FROM splits WHERE owner_id = ? ORDER BY created_at DESC', uid);
    const schedules = all('SELECT * FROM schedules WHERE owner_id = ? ORDER BY created_at DESC', uid);
    const events = all('SELECT * FROM events WHERE actor = ? ORDER BY id DESC LIMIT 200', uid);

    ctx.json(200, {
      exportedAt: new Date().toISOString(),
      profile: publicUser(ctx.user),
      spaces: spaces.map((s) => spaceDto(s, uid)),
      decisionsOwned: ownedDecisions.map((d) => ({
        id: d.id,
        title: d.title,
        method: d.method,
        status: d.status,
        createdAt: d.created_at,
        closedAt: d.closed_at
      })),
      participations: myParticipants.map((p) => ({
        decisionId: p.decision_id,
        name: p.name,
        weight: p.weight,
        joinedAt: p.joined_at
      })),
      ballots: myBallots.map((b) => ({
        decisionId: b.decision_id,
        participantId: b.participant_id,
        payload: safeJsonParse(b.payload_json, {}),
        revision: b.revision,
        updatedAt: b.updated_at
      })),
      splits: splits.map((s) => ({
        id: s.id,
        kind: s.kind,
        title: s.title,
        payload: safeJsonParse(s.payload_json, {}),
        createdAt: s.created_at
      })),
      schedules: schedules.map((s) => ({
        id: s.id,
        title: s.title,
        payload: safeJsonParse(s.payload_json, {}),
        createdAt: s.created_at
      })),
      events: events.map((e) => ({
        id: e.id,
        kind: e.kind,
        refType: e.ref_type,
        refId: e.ref_id,
        at: e.at
      }))
    });
  });

  /** 注销账号：彻底删除本人数据（PIPL 删除权）。多步删除包在事务内，中途失败不留半删状态。 */
  router.del('/api/me', (ctx) => {
    if (!ctx.user) throw unauthorized('请先登录');
    const uid = ctx.user.id;
    if (!rateLimit(`me-delete:${uid}`, 3, 60_000)) {
      throw new HttpError(429, 'RATE_LIMITED', '操作过于频繁，请稍后再试');
    }

    tx(() => {
      // 1. 本人在他人创建决策中的参与记录与本人选票。
      const myPartIds = all('SELECT id FROM participants WHERE user_id = ?', uid).map((p) => p.id);
      if (myPartIds.length) {
        run(
          `DELETE FROM ballots WHERE participant_id IN (${myPartIds.map(() => '?').join(',')})`,
          ...myPartIds
        );
      }
      run('DELETE FROM participants WHERE user_id = ?', uid);

      // 2. 收集本人创建的业务记录，先清理引用它们的审计事件。
      const ownedDecisionIds = all('SELECT id FROM decisions WHERE owner_id = ?', uid).map((d) => d.id);
      const ownedSplitIds = all('SELECT id FROM splits WHERE owner_id = ?', uid).map((s) => s.id);
      const ownedScheduleIds = all('SELECT id FROM schedules WHERE owner_id = ?', uid).map((s) => s.id);
      const ownedSpaceIds = all('SELECT id FROM spaces WHERE owner_id = ?', uid).map((s) => s.id);
      run('DELETE FROM events WHERE actor = ?', uid);
      // 本人账号与本人拥有空间的引用事件一并清理，避免孤儿记录指向已删主体
      run('DELETE FROM events WHERE ref_type = ? AND ref_id = ?', 'user', uid);
      if (ownedSpaceIds.length) {
        run(
          `DELETE FROM events WHERE ref_type = 'space' AND ref_id IN (${ownedSpaceIds.map(() => '?').join(',')})`,
          ...ownedSpaceIds
        );
      }
      if (ownedDecisionIds.length) {
        run(
          `DELETE FROM events WHERE ref_type = 'decision' AND ref_id IN (${ownedDecisionIds.map(() => '?').join(',')})`,
          ...ownedDecisionIds
        );
      }
      if (ownedSplitIds.length) {
        run(
          `DELETE FROM events WHERE ref_type = 'split' AND ref_id IN (${ownedSplitIds.map(() => '?').join(',')})`,
          ...ownedSplitIds
        );
      }
      if (ownedScheduleIds.length) {
        run(
          `DELETE FROM events WHERE ref_type = 'schedule' AND ref_id IN (${ownedScheduleIds.map(() => '?').join(',')})`,
          ...ownedScheduleIds
        );
      }

      // 3. 解除空间成员关系，删除本人创建的业务数据（决策记录级联清理其参与者 / 选票）。
      run('DELETE FROM space_members WHERE user_id = ?', uid);
      run('DELETE FROM decisions WHERE owner_id = ?', uid);
      run('DELETE FROM splits WHERE owner_id = ?', uid);
      run('DELETE FROM schedules WHERE owner_id = ?', uid);
      run('DELETE FROM spaces WHERE owner_id = ?', uid);
      run('DELETE FROM sessions WHERE user_id = ?', uid);
      run('DELETE FROM users WHERE id = ?', uid);
    });

    ctx.clearCookie('dg_sid');
    ctx.json(200, { ok: true });
  });
}

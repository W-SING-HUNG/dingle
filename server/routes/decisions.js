/**
 * 决策路由：创建 / 参与 / 投票 / 实时结果 / 复核。
 */
import { get, run, tx, logEvent } from '../db.js';
import {
  HttpError,
  bad,
  cleanText,
  conflict,
  forbidden,
  invalidState,
  notFound,
  rateLimit,
  unauthorized,
  safeJsonParse
} from '../http.js';
import { tally, validateBallot } from '../engine/rank.js';
import { emit, subscribe } from '../sse.js';
import {
  canManageDecision,
  canViewDecision,
  computeResult,
  decisionDto,
  ensureOpen,
  ensureParticipant,
  findMyParticipant,
  isMethod,
  listDecisions,
  loadDecisionRow,
  maybeAutoClose,
  normalizeOptions,
  normalizeSettings,
  participantsOf,
  ballotsOf,
  tallyInput
} from '../service/decision.js';
import { assertMember } from '../service/space.js';
import { cleanName } from './auth.js';

function requireUser(ctx) {
  if (!ctx.user) throw unauthorized('请先登录');
  return ctx.user;
}

/** 管理者校验：未登录返回 401，已登录但无权按 404 隐藏资源存在性。 */
function requireManage(ctx, row) {
  if (!canManageDecision(ctx, row)) {
    if (!ctx.user) throw unauthorized('请先登录');
    throw notFound('该决策不存在或已被删除');
  }
}

function cleanTitle(v) {
  const title = cleanText(v).trim();
  if (title.length < 2) throw bad('标题至少 2 个字');
  if (title.length > 80) throw bad('标题最多 80 个字');
  return title;
}

export function register(router) {
  /* ------------------------------ 列表 ------------------------------ */
  router.get('/api/decisions', (ctx) => {
    const items = listDecisions(ctx, {
      spaceId: ctx.query.spaceId,
      status: ctx.query.status,
      mine: ctx.query.mine === '1' || ctx.query.mine === 'true',
      limit: ctx.query.limit
    });
    ctx.json(200, { items, nextCursor: null });
  });

  /* ------------------------------ 创建 ------------------------------ */
  router.post('/api/decisions', (ctx) => {
    const user = requireUser(ctx);
    if (!rateLimit(`mkdec:${user.id}`, 40, 60_000)) {
      throw new HttpError(429, 'RATE_LIMITED', '创建过于频繁，请稍后再试');
    }
    const method = String(ctx.body.method || 'single_choice');
    if (!isMethod(method)) throw bad('不支持的投票方式');
    const title = cleanTitle(ctx.body.title);
    const description = cleanText(ctx.body.description, { multiline: true }).slice(0, 400);
    const options = normalizeOptions(ctx.body.options, method);
    const spaceId = ctx.body.spaceId ? String(ctx.body.spaceId) : null;
    if (spaceId) assertMember(spaceId, user.id);

    const settings = normalizeSettings(ctx.body.settings, method);
    // 默认对持有链接的人开放：无空间归属时不强制先注册再加入空间。
    if (!ctx.body.settings?.visibility) {
      settings.visibility = 'link';
    }
    if (settings.visibility === 'space' && !spaceId) {
      settings.visibility = 'link';
    }

    const id = globalThis.crypto.randomUUID();
    const now = new Date().toISOString();
    tx(() => {
      run(
        `INSERT INTO decisions (id, space_id, owner_id, title, description, method, options_json, settings_json, status, deadline, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
        id,
        spaceId,
        user.id,
        title,
        description,
        method,
        JSON.stringify(options),
        JSON.stringify(settings),
        settings.deadline,
        now
      );
      // 创建者自动成为首位参与者。
      run(
        'INSERT INTO participants (id, decision_id, user_id, guest_key, name, weight, joined_at) VALUES (?, ?, ?, NULL, ?, 1, ?)',
        globalThis.crypto.randomUUID(),
        id,
        user.id,
        user.name,
        now
      );
    });
    logEvent({
      kind: 'decision.create',
      actor: user.id,
      refType: 'decision',
      refId: id,
      data: { method, optionCount: options.length }
    });
    const dto = decisionDto(ctx, loadDecisionRow(id));
    ctx.json(201, { decision: dto });
  });

  /* ------------------------------ 详情 ------------------------------ */
  router.get('/api/decisions/:id', (ctx) => {
    const row = maybeAutoClose(loadDecisionRow(ctx.params.id));
    if (!canViewDecision(ctx, row)) throw forbidden('该决策仅空间成员可见');
    ctx.json(200, { decision: decisionDto(ctx, row) });
  });

  /* ------------------------------ 修改 / 取消 / 删除 ------------------------------ */
  router.patch('/api/decisions/:id', (ctx) => {
    const row = loadDecisionRow(ctx.params.id);
    requireManage(ctx, row);
    if (ctx.body.status === 'canceled') {
      if (row.status === 'closed') throw invalidState('已结束的决策不可取消');
      run(
        'UPDATE decisions SET status = ?, canceled_at = ? WHERE id = ?',
        'canceled',
        new Date().toISOString(),
        row.id
      );
      emit(row.id, 'closed', { status: 'canceled' });
      ctx.json(200, { decision: decisionDto(ctx, loadDecisionRow(row.id)) });
      return;
    }
    if (row.status !== 'open') throw invalidState('已结束的决策不可修改');

    const sets = [];
    const params = [];
    const voted = get('SELECT COUNT(*) AS c FROM ballots WHERE decision_id = ?', row.id).c;
    if (ctx.body.title !== undefined) {
      sets.push('title = ?');
      params.push(cleanTitle(ctx.body.title));
    }
    if (ctx.body.description !== undefined) {
      sets.push('description = ?');
      params.push(cleanText(ctx.body.description, { multiline: true }).slice(0, 400));
    }
    if (ctx.body.settings !== undefined) {
      // 已有选票后，影响计票口径 / 身份 / 可见性的设置锁定，仅允许修改标题 / 描述。
      if (voted > 0) throw conflict('已有选票，不可修改计票规则');
      const settings = normalizeSettings(ctx.body.settings, row.method);
      sets.push('settings_json = ?', 'deadline = ?');
      params.push(JSON.stringify(settings), settings.deadline);
    }
    if (ctx.body.options !== undefined) {
      if (voted > 0) throw conflict('已有选票，不可修改选项');
      const options = normalizeOptions(ctx.body.options, row.method);
      sets.push('options_json = ?');
      params.push(JSON.stringify(options));
    }
    if (!sets.length) throw bad('未提供可修改的内容');
    params.push(row.id);
    run(`UPDATE decisions SET ${sets.join(', ')} WHERE id = ?`, ...params);
    ctx.json(200, { decision: decisionDto(ctx, loadDecisionRow(row.id)) });
  });

  router.del('/api/decisions/:id', (ctx) => {
    const row = loadDecisionRow(ctx.params.id);
    requireManage(ctx, row);
    run('DELETE FROM decisions WHERE id = ?', row.id);
    logEvent({ kind: 'decision.delete', actor: ctx.user?.id, refType: 'decision', refId: row.id });
    ctx.json(200, { ok: true });
  });

  /* ------------------------------ 加入 ------------------------------ */
  router.post('/api/decisions/:id/join', (ctx) => {
    if (!rateLimit(`join:${ctx.ip}`, 20, 60_000)) {
      throw new HttpError(429, 'RATE_LIMITED', '加入过于频繁，请稍后再试');
    }
    const row = loadDecisionRow(ctx.params.id);
    // 与投票口径一致：已结束 / 已取消的决策拒绝新参与者，返回 422。
    if (row.status === 'closed') throw invalidState('该决策已结束');
    if (row.status === 'canceled') throw invalidState('该决策已被取消');
    if (!canViewDecision(ctx, row)) throw forbidden('该决策仅空间成员可见');
    const name = ctx.body?.name ? cleanName(ctx.body.name, '昵称') : undefined;
    const wasNew = !findMyParticipant(ctx, row.id);
    const participant = ensureParticipant(ctx, row, name);
    const fresh = loadDecisionRow(row.id);
    if (wasNew) {
      emit(row.id, 'participant', {
        participantCount: participantsOf(row.id).length,
        votedCount: ballotsOf(row.id).length
      });
    }
    ctx.json(200, {
      participant: {
        id: participant.id,
        name: participant.name,
        weight: participant.weight,
        hasVoted: Boolean(
          get('SELECT id FROM ballots WHERE decision_id = ? AND participant_id = ?', row.id, participant.id)
        )
      },
      decision: decisionDto(ctx, fresh)
    });
  });

  /* ------------------------------ 投票 ------------------------------ */
  router.put('/api/decisions/:id/ballot', (ctx) => {
    const row = loadDecisionRow(ctx.params.id);
    if (!rateLimit(`vote:${ctx.ip}`, 120, 60_000)) {
      throw new HttpError(429, 'RATE_LIMITED', '提交过于频繁，请稍后再试');
    }
    if (!canViewDecision(ctx, row)) throw forbidden('该决策仅空间成员可见');
    ensureOpen(row);
    const settings = safeJsonParse(row.settings_json, {});
    const options = safeJsonParse(row.options_json, []);
    const participant = ensureParticipant(ctx, row);
    const existing = get(
      'SELECT * FROM ballots WHERE decision_id = ? AND participant_id = ?',
      row.id,
      participant.id
    );
    if (existing && settings.allowChange === false) {
      throw conflict('该决策不允许改票，已提交过选票');
    }
    const payload = ctx.body.payload;
    const check = validateBallot(row.method, options, payload, {
      maxPoints: Number(settings.maxPoints ?? 100)
    });
    if (!check.ok) throw bad(check.error || '投票内容不合法');
    const now = new Date().toISOString();
    // UPSERT：并发首票撞唯一约束时走覆盖分支，不抛 500；重复投票为覆盖而非追加。
    run(
      `INSERT INTO ballots (id, decision_id, participant_id, payload_json, revision, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)
       ON CONFLICT (decision_id, participant_id) DO UPDATE SET
         payload_json = excluded.payload_json,
         revision = ballots.revision + 1,
         updated_at = excluded.updated_at`,
      globalThis.crypto.randomUUID(),
      row.id,
      participant.id,
      JSON.stringify(payload),
      now,
      now
    );
    const votedCount = ballotsOf(row.id).length;
    const participantCount = participantsOf(row.id).length;
    let result = null;
    if (settings.liveResult) {
      try {
        result = computeResult(row);
      } catch (err) {
        console.error('[tally] failed', err);
      }
    }
    emit(row.id, 'ballot', {
      votedCount,
      participantCount,
      changed: Boolean(existing),
      result: settings.liveResult ? result : null
    });
    logEvent({
      kind: 'ballot.cast',
      actor: ctx.user?.id || ctx.guestKey,
      refType: 'decision',
      refId: row.id,
      data: { revision: existing ? existing.revision + 1 : 1 }
    });
    const ballot = get(
      'SELECT * FROM ballots WHERE decision_id = ? AND participant_id = ?',
      row.id,
      participant.id
    );
    ctx.json(200, {
      ballot: {
        participantId: ballot.participant_id,
        payload: safeJsonParse(ballot.payload_json, {}),
        revision: ballot.revision,
        updatedAt: ballot.updated_at
      },
      result,
      votedCount,
      participantCount
    });
  });

  /* ------------------------------ 结束 ------------------------------ */
  router.post('/api/decisions/:id/close', (ctx) => {
    const row = maybeAutoClose(loadDecisionRow(ctx.params.id));
    if (row.status === 'closed') {
      // 已关闭的早返回分支同样过可见性校验，避免空间可见决策经此接口泄露给非成员。
      if (!canViewDecision(ctx, row)) throw forbidden('该决策仅空间成员可见');
      ctx.json(200, {
        decision: decisionDto(ctx, row),
        result: safeJsonParse(row.result_json, null)
      });
      return;
    }
    if (row.status === 'canceled') throw invalidState('该决策已被取消');
    if (!canManageDecision(ctx, row)) throw forbidden('仅创建者可提前结束');
    // 计算结果、落库与审计事件放在同一事务；UPDATE 带状态守卫，并发关闭只有一方生效；
    // 事务内重算结果，避免计算与落库之间的选票串入导致结果陈旧。
    const outcome = tx(() => {
      const fresh = loadDecisionRow(row.id);
      if (fresh.status !== 'open') return { fresh, raced: true, result: null };
      const result = computeResult(fresh);
      const now = new Date().toISOString();
      run(
        'UPDATE decisions SET status = ?, closed_at = ?, result_json = ? WHERE id = ? AND status = ?',
        'closed',
        now,
        JSON.stringify(result),
        row.id,
        'open'
      );
      logEvent({ kind: 'decision.close', actor: ctx.user?.id, refType: 'decision', refId: row.id });
      return { fresh: loadDecisionRow(row.id), raced: false, result };
    });
    emit(row.id, 'closed', { status: 'closed', result: outcome.result });
    ctx.json(200, {
      decision: decisionDto(ctx, outcome.fresh),
      result: outcome.fresh.result_json ? safeJsonParse(outcome.fresh.result_json, null) : outcome.result
    });
  });

  /* ------------------------------ 结果 ------------------------------ */
  router.get('/api/decisions/:id/result', (ctx) => {
    const row = maybeAutoClose(loadDecisionRow(ctx.params.id));
    if (!canViewDecision(ctx, row)) throw forbidden('该决策仅空间成员可见');
    const settings = safeJsonParse(row.settings_json, {});
    if (row.status === 'open' && !settings.liveResult && !canManageDecision(ctx, row)) {
      throw forbidden('结果暂不公开，决策结束后可查看');
    }
    if (row.status === 'canceled') throw invalidState('该决策已被取消');
    const result =
      row.status === 'closed' && row.result_json ? safeJsonParse(row.result_json, null) : computeResult(row);
    ctx.json(200, { result, status: row.status });
  });

  /* ------------------------------ 实时推送 ------------------------------ */
  router.get('/api/decisions/:id/stream', (ctx) => {
    const row = loadDecisionRow(ctx.params.id);
    if (!canViewDecision(ctx, row)) throw forbidden('该决策仅空间成员可见');
    const participants = participantsOf(row.id).length;
    const ballots = ballotsOf(row.id).length;
    subscribe(ctx, row.id, {
      event: 'snapshot',
      data: {
        status: row.status,
        participantCount: participants,
        votedCount: ballots,
        participationPct: participants ? Math.round((ballots / participants) * 1000) / 10 : 0
      }
    });
  });

  /* ------------------------------ 凭据导出与复核 ------------------------------ */
  router.get('/api/decisions/:id/evidence', (ctx) => {
    const row = loadDecisionRow(ctx.params.id);
    if (!canViewDecision(ctx, row)) throw forbidden('该决策仅空间成员可见');
    if (row.status === 'canceled') throw invalidState('该决策已被取消，凭据不可导出');
    const settings = safeJsonParse(row.settings_json, {});
    // 与结果接口同一道门槛：未公开实时结果的开放决策，非管理者不能提前拿到选票明细。
    if (row.status === 'open' && !settings.liveResult && !canManageDecision(ctx, row)) {
      throw forbidden('结果暂不公开，决策结束后可导出凭据');
    }
    const result =
      row.status === 'closed' && row.result_json ? safeJsonParse(row.result_json, null) : computeResult(row);
    const input = tallyInput(row);
    ctx.json(200, {
      evidence: {
        decisionId: row.id,
        title: row.title,
        method: row.method,
        options: safeJsonParse(row.options_json, []),
        settings,
        ballots: input.ballots,
        result,
        hash: result?.integrity?.hash || null,
        generatedAt: new Date().toISOString()
      }
    });
  });

  router.post('/api/decisions/:id/verify', (ctx) => {
    if (!rateLimit(`verify:${ctx.ip}`, 20, 60_000)) {
      throw new HttpError(429, 'RATE_LIMITED', '复核请求过于频繁，请稍后再试');
    }
    const evidence = ctx.body?.evidence;
    if (!evidence || typeof evidence !== 'object') throw bad('请提供凭据 JSON');
    const { decisionId, method, options, ballots, settings } = evidence;
    if (!decisionId || !method || !Array.isArray(options) || !Array.isArray(ballots)) {
      throw bad('凭据格式不正确，缺少必要字段');
    }
    // 凭据选票数量上限 500，超出拒绝复核。
    if (ballots.length > 500) throw bad('凭据包含的选票数量超出限制');
    let recomputed;
    try {
      recomputed = tally({
        decisionId,
        method,
        options,
        ballots: ballots.map((b) => ({
          participantId: String(b.participantId),
          weight: Number(b.weight) || 1,
          payload: b.payload
        })),
        settings: settings || {}
      });
    } catch {
      throw bad('凭据无法被解析');
    }
    const expectedHash = evidence.hash || evidence.result?.integrity?.hash || null;
    const recomputedHash = recomputed.integrity?.hash || null;
    ctx.json(200, {
      valid: Boolean(expectedHash && recomputedHash && expectedHash === recomputedHash),
      recomputedHash,
      expectedHash,
      recomputedWinner: recomputed.winner,
      originalWinner: evidence.result?.winner || null,
      winnerMatches: (evidence.result?.winner || null) === (recomputed.winner || null)
    });
  });
}

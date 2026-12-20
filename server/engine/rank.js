// 决策投票引擎：六种投票方式的计票与校验。纯函数、零依赖、确定性。
import { contentHash } from './hash.js';

const METHODS = ['single_choice', 'approval', 'ranking', 'score', 'budget', 'yes_no'];
const VERSION = '1.0.0';

/** 校验选项列表：空、重复、超 12 个、空标识。返回错误信息或 null。 */
function validateOptions(options) {
  if (!Array.isArray(options) || options.length === 0) return '选项为空';
  if (options.length > 12) return '选项不能超过 12 个';
  const ids = options.map((o) => o && o.id);
  if (ids.some((id) => typeof id !== 'string' || id === '')) return '选项标识不能为空';
  if (new Set(ids).size !== ids.length) return '选项标识重复';
  return null;
}

function bad(error) {
  return { ok: false, error };
}
function good() {
  return { ok: true };
}

/**
 * 校验单张选票是否合法。
 * @param {string} method 投票方式
 * @param {Array} options DecisionOption 列表
 * @param {object} payload 选票内容
 * @param {object} [opts] { maxPoints } 预算点数上限
 */
export function validateBallot(method, options, payload, opts = {}) {
  const optErr = validateOptions(options);
  if (optErr) return bad(optErr);
  if (!METHODS.includes(method)) return bad('未知投票方式');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return bad('选票内容必须是对象');
  const maxPoints = Number(opts.maxPoints ?? 100);
  const ids = new Set(options.map((o) => o.id));
  const hasId = (id) => typeof id === 'string' && ids.has(id);

  switch (method) {
    case 'single_choice':
      if (!hasId(payload.optionId)) return bad('选票未选择有效选项');
      return good();
    case 'approval':
      if (!Array.isArray(payload.optionIds)) return bad('批准投票选项必须是数组');
      if (payload.optionIds.length === 0) return bad('至少批准 1 个选项');
      if (payload.optionIds.some((id) => !hasId(id))) return bad('选票包含无效选项');
      if (new Set(payload.optionIds).size !== payload.optionIds.length) return bad('选票选项重复');
      return good();
    case 'ranking':
      // 允许只排部分选项：已排名者按首选在前，未排名者在成对对比中记为平手/垫底。
      if (!Array.isArray(payload.ranked) || payload.ranked.length === 0) return bad('排序结果必须是非空数组');
      if (payload.ranked.some((id) => !hasId(id))) return bad('选票包含无效选项');
      if (new Set(payload.ranked).size !== payload.ranked.length) return bad('排序选项重复');
      return good();
    case 'score': {
      if (!payload.scores || typeof payload.scores !== 'object') return bad('评分必须是对象');
      for (const [id, v] of Object.entries(payload.scores)) {
        if (!hasId(id)) return bad('评分包含无效选项');
        if (!Number.isInteger(v) || v < 0 || v > 100) return bad('评分必须是 0–100 的整数');
      }
      return good();
    }
    case 'budget': {
      if (!payload.allocations || typeof payload.allocations !== 'object')
        return bad('预算投票的点数分配不完整');
      const entries = Object.entries(payload.allocations);
      let sum = 0;
      for (const [id, v] of entries) {
        if (!hasId(id)) return bad('预算投票包含无效选项');
        if (typeof v !== 'number' || !Number.isInteger(v)) return bad('预算投票的点数必须为非负整数');
        if (v < 0) return bad('预算投票的点数不能为负');
        if (v > maxPoints) return bad('预算投票的单项点数不能超过上限');
        sum += v;
      }
      if (entries.length === 0 || sum === 0) return bad('预算投票的点数总额不能为 0');
      if (sum > maxPoints) return bad(`预算投票的点数总额不能超过 ${maxPoints} 点`);
      return good();
    }
    case 'yes_no':
      if (!['yes', 'no', 'abstain'].includes(payload.choice)) return bad('表决结果必须是赞成/反对/弃权');
      return good();
  }
}

/**
 * 规范化计票设置，用于完整性哈希绑定：门槛 / 法定人数 / 点数上限 / 权重模式 / 匿名级别。
 * 改动其中任何一项，哈希都应随之变化。
 */
function normalizeSettings(settings = {}) {
  return {
    threshold: ['majority', 'supermajority', 'unanimous'].includes(settings.threshold)
      ? settings.threshold
      : 'majority',
    quorumPct: Number.isFinite(Number(settings.quorumPct)) ? Number(settings.quorumPct) : 0,
    maxPoints: Number.isFinite(Number(settings.maxPoints)) ? Number(settings.maxPoints) : 100,
    weightMode: settings.weightMode === 'custom' ? 'custom' : 'equal',
    anonymity: typeof settings.anonymity === 'string' && settings.anonymity ? settings.anonymity : 'none'
  };
}

/**
 * 权重解析：
 * - weightMode === 'equal'：强制权重 1（忽略选票自带 weight）；
 * - weightMode === 'custom'：采信传入权重。
 * 传入权重必须为正实数，否则该票非法（与模式无关）。
 */
function resolveWeight(b, weightMode) {
  const raw = Number(b.weight ?? 1);
  if (!Number.isFinite(raw) || raw <= 0) return null;
  return weightMode === 'custom' ? raw : 1;
}

/** 拆分合法与非法选票。 */
function splitBallots(method, options, ballots, ctx) {
  const { maxPoints, weightMode } = ctx;
  const valid = [];
  const invalid = [];
  for (const b of ballots || []) {
    const weight = resolveWeight(b, weightMode);
    if (weight === null) {
      invalid.push(b);
      continue;
    }
    const v = validateBallot(method, options, b.payload, { maxPoints });
    if (!v.ok) invalid.push(b);
    else valid.push({ ...b, weight });
  }
  return { valid, invalid };
}

/** 中位数（整数/浮点通用）。 */
function median(arr) {
  if (arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

/** 检测两两对比图中是否存在有向环（偏好循环）。 */
function detectCycle(W) {
  const n = W.length;
  const state = new Array(n).fill(0); // 0 未访问 1 在栈 2 已完成
  const dfs = (u) => {
    state[u] = 1;
    for (let v = 0; v < n; v++) {
      if (W[u][v] > W[v][u]) {
        if (state[v] === 1) return true;
        if (state[v] === 0 && dfs(v)) return true;
      }
    }
    state[u] = 2;
    return false;
  };
  for (let i = 0; i < n; i++) if (state[i] === 0 && dfs(i)) return true;
  return false;
}

/** 单选：一人一票，权重累加到对应选项。 */
function tallySingleChoice(valid, options) {
  const votes = Object.fromEntries(options.map((o) => [o.id, 0]));
  for (const b of valid) votes[b.payload.optionId] += b.weight;
  const entries = options.map((o) => ({
    optionId: o.id,
    label: o.label,
    score: votes[o.id],
    stats: { firstPlace: votes[o.id], avgScore: 0, medianScore: 0, approvals: votes[o.id], points: 0 }
  }));
  entries.sort((a, b) => b.score - a.score || a.optionId.localeCompare(b.optionId));
  return { entries, meta: { passed: null, algorithm: 'plurality' } };
}

/** 批准投票：按批准数排序，平分时看被反对次数，再看原始顺序。 */
function tallyApproval(valid, options) {
  const approvals = Object.fromEntries(options.map((o) => [o.id, 0]));
  const opposed = Object.fromEntries(options.map((o) => [o.id, 0]));
  for (const b of valid) {
    const approved = new Set(b.payload.optionIds);
    for (const o of options) {
      if (approved.has(o.id)) approvals[o.id] += b.weight;
      else opposed[o.id] += b.weight;
    }
  }
  const entries = options.map((o) => ({
    optionId: o.id,
    label: o.label,
    score: approvals[o.id],
    stats: { firstPlace: 0, avgScore: 0, medianScore: 0, approvals: approvals[o.id], points: 0 },
    tie: opposed[o.id]
  }));
  entries.sort((a, b) => b.score - a.score || a.tie - b.tie || a.optionId.localeCompare(b.optionId));
  return { entries, meta: { passed: null, algorithm: 'approval' } };
}

/** 排序投票：Schulze 最强路径法 + Copeland 并列次序，附固定标尺 Borda 分数。 */
function tallyRanking(valid, options) {
  const n = options.length;
  const idx = Object.fromEntries(options.map((o, i) => [o.id, i]));
  const W = Array.from({ length: n }, () => new Array(n).fill(0));
  const firstPlace = new Array(n).fill(0);
  const borda = new Array(n).fill(0);
  for (const b of valid) {
    const order = b.payload.ranked.map((id) => idx[id]).filter((i) => i !== undefined);
    const w = b.weight;
    if (order.length) firstPlace[order[0]] += w;
    const rankedSet = new Set(order);
    const unranked = [...Array(n).keys()].filter((i) => !rankedSet.has(i));
    const u = unranked.length;
    // 固定 n 个选项的 Borda 标尺：已排名者按 n−1−r 计分；未排名选项平分剩余底部位置
    // （位置 0..u−1 的平均分 = (u−1)/2），避免不同长度选票标尺漂移。
    const unrankedScore = u > 0 ? (u - 1) / 2 : 0;
    for (let r = 0; r < order.length; r++) borda[order[r]] += w * (n - 1 - r);
    for (const i of unranked) borda[i] += w * unrankedScore;
    // 成对偏好：已排名优于未排名；未排名之间平手（不记对决票）。
    for (const a of order) for (const i of unranked) W[a][i] += w;
    for (let r = 0; r < order.length; r++) {
      for (let c = r + 1; c < order.length; c++) W[order[r]][order[c]] += w;
    }
  }
  const copeland = new Array(n).fill(0);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && W[i][j] > W[j][i]) copeland[i]++;
  // Floyd-Warshall 求最强路径 P[i][j]
  const P = W.map((row) => row.slice());
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) P[i][j] = Math.max(P[i][j], Math.min(P[i][k], P[k][j]));
  let condorcet = null;
  for (let i = 0; i < n; i++) {
    if (options.every((_, j) => i === j || W[i][j] > W[j][i])) {
      condorcet = options[i].id;
      break;
    }
  }
  const cycle = detectCycle(W);
  const cmp = (a, b) => {
    if (P[a][b] !== P[b][a]) return P[b][a] - P[a][b];
    if (copeland[a] !== copeland[b]) return copeland[b] - copeland[a];
    return a - b;
  };
  const order = [...Array(n).keys()].sort(cmp);
  const entries = order.map((i) => ({
    optionId: options[i].id,
    label: options[i].label,
    score: borda[i],
    stats: { firstPlace: firstPlace[i], avgScore: 0, medianScore: 0, approvals: 0, points: borda[i] }
  }));
  const total = borda.reduce((s, x) => s + x, 0);
  const topGapPct = n >= 2 && total > 0 ? round1(((borda[order[0]] - borda[order[1]]) / total) * 100) : 0;
  return {
    entries,
    meta: {
      pairwise: W,
      condorcet,
      algorithm: 'schulze',
      consistency: { condorcetWinnerExists: condorcet !== null, cycleDetected: cycle, topGapPct }
    }
  };
}

/** 评分投票：平均分排序，并列看中位数，再看原始顺序。 */
function tallyScore(valid, options) {
  const buckets = Object.fromEntries(options.map((o) => [o.id, []]));
  for (const b of valid) for (const [id, v] of Object.entries(b.payload.scores)) buckets[id].push(v);
  const entries = options.map((o) => {
    const arr = buckets[o.id];
    const avg = arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : 0;
    return {
      optionId: o.id,
      label: o.label,
      score: round1(avg),
      rawAvg: avg,
      stats: {
        firstPlace: 0,
        avgScore: round1(avg),
        medianScore: median(arr),
        approvals: arr.length,
        points: 0
      }
    };
  });
  entries.sort(
    (a, b) =>
      b.rawAvg - a.rawAvg || b.stats.medianScore - a.stats.medianScore || a.optionId.localeCompare(b.optionId)
  );
  return { entries, meta: { passed: null, algorithm: 'score' } };
}

/** 预算投票：按累计点数排序，并列看平均点数，再看原始顺序。 */
function tallyBudget(valid, options, maxPoints) {
  const points = Object.fromEntries(options.map((o) => [o.id, 0]));
  for (const b of valid) for (const [id, v] of Object.entries(b.payload.allocations)) points[id] += v;
  const n = valid.length || 1;
  const entries = options.map((o) => ({
    optionId: o.id,
    label: o.label,
    score: points[o.id],
    stats: {
      firstPlace: 0,
      avgScore: round1(points[o.id] / n),
      medianScore: 0,
      approvals: valid.length,
      points: points[o.id]
    }
  }));
  entries.sort(
    (a, b) => b.score - a.score || b.stats.avgScore - a.stats.avgScore || a.optionId.localeCompare(b.optionId)
  );
  return { entries, meta: { passed: null, algorithm: 'budget', maxPoints } };
}

/** 赞成/反对/弃权：按门槛与法定人数判定是否通过。 */
function tallyYesNo(settings, valid, options, invited) {
  const count = { yes: 0, no: 0, abstain: 0 };
  for (const b of valid) count[b.payload.choice] += b.weight;
  const eligible = count.yes + count.no;
  const threshold = settings.threshold ?? 'majority';
  const quorumPct = Number(settings.quorumPct ?? 0);
  const quorumMet = invited === 0 ? true : (eligible / invited) * 100 >= quorumPct;
  let rulePassed = false;
  if (eligible > 0) {
    if (threshold === 'supermajority') rulePassed = count.yes / eligible >= 2 / 3;
    // unanimous（全体一致）口径：反对票为 0（弃权不计反对）且至少 1 票赞成；
    // 弃权者既不计反对，也不计赞成，因此纯弃权 / 零赞成不能判通过。
    else if (threshold === 'unanimous') rulePassed = count.no === 0 && count.yes >= 1;
    else rulePassed = count.yes > count.no;
  }
  const passed = quorumMet && rulePassed;
  const choiceOf = (id) => {
    if (id === 'yes' || id === 'no' || id === 'abstain') return id;
    const idx = options.findIndex((o) => o.id === id);
    return ['yes', 'no', 'abstain'][idx] || 'abstain';
  };
  const entries = options.map((o) => {
    const c = choiceOf(o.id);
    return {
      optionId: o.id,
      label: o.label,
      score: count[c],
      stats: { firstPlace: 0, avgScore: 0, medianScore: 0, approvals: count[c], points: 0 }
    };
  });
  entries.sort((a, b) => b.score - a.score || a.optionId.localeCompare(b.optionId));
  const yesId = options.find((o) => choiceOf(o.id) === 'yes')?.id ?? null;
  // 未通过时 winners 必须为空、winner 为 null：不得把 no 选项当作赢家。
  const winners = passed && yesId ? [yesId] : [];
  return {
    entries,
    meta: { passed, winners, winner: winners[0] ?? null, algorithm: 'yes_no', quorumMet, eligible }
  };
}

/** 生成 3–6 条通顺、确定性的中文解释。 */
function buildExplanation(method, ctx) {
  const lines = [];
  const { validCount, invited, participationPct, ranking, meta } = ctx;
  lines.push(
    validCount === 0
      ? '还没有人投票，结果暂未产生。'
      : `共 ${validCount} 人参与${invited ? `，受邀 ${invited} 人（${participationPct}%）` : ''}。`
  );
  if (validCount === 0) return lines;

  // 并列判定用未取整的原始分（rawScore / rawAvg），避免四舍五入后把不同均值误判为并列。
  const top = ranking.filter((e) => e.rawScore === ranking[0]?.rawScore);
  const labelOf = (id) => ranking.find((e) => e.optionId === id)?.label ?? id;
  if (top.length > 1) {
    lines.push(
      `第一名有 ${top.length} 个选项并列（${top.map((e) => `「${e.label}」`).join('、')}），暂未产生唯一胜者。`
    );
  } else if (ranking[0]) {
    lines.push(`「${ranking[0].label}」以 ${ranking[0].score} 分位居第一。`);
  }

  if (method === 'ranking') {
    if (meta.condorcet)
      lines.push(`「${labelOf(meta.condorcet)}」在两两对比中击败了所有对手，是 Condorcet 胜者。`);
    else lines.push('没有选项在两两对比中击败所有对手，按 Schulze 最强路径排序。');
    lines.push(
      meta.consistency.cycleDetected
        ? '检测到循环偏好（A>B>C>A），结果由 Schulze 方法消解。'
        : '不存在循环偏好，排序结果稳定。'
    );
  } else if (method === 'yes_no') {
    if (meta.passed) lines.push('赞成票达到设定门槛，议案通过。');
    else if (!meta.quorumMet) lines.push('参与人数未达法定人数，结果不具备效力。');
    else lines.push('赞成票未达到设定门槛，议案未通过。');
  } else if (method === 'approval') {
    lines.push(`最高批准数为 ${ranking[0]?.score ?? 0} 票。`);
  } else if (method === 'score') {
    lines.push(`「${ranking[0].label}」平均得分 ${ranking[0].score} 分。`);
  } else if (ranking[0]) {
    lines.push(`「${ranking[0].label}」获得 ${ranking[0].score} 分。`);
  }
  return lines.slice(0, 6);
}

/** 构造完整性哈希快照与元信息。 */
function buildIntegrity(decisionId, method, options, filtered, built, now, settingsSnapshot) {
  const snapshot = {
    decisionId,
    method,
    options: options.map((o) => ({ id: o.id, label: o.label })),
    settings: settingsSnapshot,
    ballots: filtered
      .map((b) => ({ participantId: b.participantId, weight: b.weight, payload: b.payload }))
      .sort((a, b) => (String(a.participantId) < String(b.participantId) ? -1 : 1))
  };
  return {
    algorithm: built.meta.algorithm,
    version: VERSION,
    hash: contentHash(snapshot),
    computedAt: now ?? new Date().toISOString(),
    ballotCount: filtered.length
  };
}

/**
 * 汇总一次决策的完整计票结果。
 * @param {object} input { decisionId, method, options, ballots, settings, invited, now }
 * @returns {object} 计数、排序、胜者、通过状态、成对矩阵、一致性标记、解释与完整性哈希
 */
export function tally(input = {}) {
  const decisionId = input.decisionId ?? null;
  const method = input.method ?? 'single_choice';
  const options = Array.isArray(input.options) ? input.options : [];
  const rawBallots = Array.isArray(input.ballots) ? input.ballots : [];
  const settings = input.settings ?? {};
  // 受邀人数优先级：显式入参 > settings.invited（服务层参与者总数）> 已投票数；
  // 回落已投票数会使法定人数恒按 100% 参与率判定，校验失效。
  const invitedRaw = input.invited ?? Number(settings.invited);
  const invited = Number.isFinite(invitedRaw) && invitedRaw > 0 ? invitedRaw : rawBallots.length;
  const maxPoints = Number(settings.maxPoints ?? 100);
  const weightMode = settings.weightMode === 'custom' ? 'custom' : 'equal';

  // 同一 participantId 重复投票只保留最后一张（后票覆盖前票），不重复计权重。
  const lastByPid = new Map();
  for (const b of rawBallots) {
    if (b && b.participantId != null) lastByPid.set(String(b.participantId), b);
  }
  const ballots = rawBallots.filter(
    (b) => !b || b.participantId == null || lastByPid.get(String(b.participantId)) === b
  );

  const { valid, invalid } = splitBallots(method, options, ballots, { maxPoints, weightMode });
  // 预算票总额超过上限视为非法选票（防御性复核，校验层已拦截）。
  const filtered = valid.filter((b) => {
    if (method !== 'budget') return true;
    const sum = Object.values(b.payload.allocations).reduce((s, x) => s + x, 0);
    if (sum > maxPoints || sum === 0) {
      invalid.push(b);
      return false;
    }
    return true;
  });

  let built;
  switch (method) {
    case 'approval':
      built = tallyApproval(filtered, options);
      break;
    case 'ranking':
      built = tallyRanking(filtered, options);
      break;
    case 'score':
      built = tallyScore(filtered, options);
      break;
    case 'budget':
      built = tallyBudget(filtered, options, maxPoints);
      break;
    case 'yes_no':
      built = tallyYesNo(settings, filtered, options, invited);
      break;
    default:
      built = tallySingleChoice(filtered, options);
  }

  const totalScore = built.entries.reduce((s, e) => s + e.score, 0);
  const ranking = built.entries.map((e, i) => ({
    ...e,
    share: totalScore > 0 ? Math.round((e.score / totalScore) * 1000) / 1000 : 0,
    rank: i + 1,
    rawScore: e.rawAvg ?? e.score
  }));
  const top = ranking.filter((e) => e.rawScore === ranking[0]?.rawScore);
  const winners = filtered.length === 0 ? [] : (built.meta.winners ?? top.map((e) => e.optionId));
  const winner = built.meta.winner ?? (winners.length === 1 ? winners[0] : null);

  const weightedVoted = filtered.reduce((s, b) => s + b.weight, 0);
  const participationPct = invited > 0 ? round1((weightedVoted / invited) * 100) : 0;
  const quorumPct = Number(settings.quorumPct ?? 0);
  // 具体方法自己算过法定人数（例如表决只把"赞成/反对"算有效参与）就以它为准，
  // 否则按加权投票人数 / 受邀人数据算，保证 counts.quorumMet 与 passed 口径一致。
  const quorumMet =
    typeof built.meta.quorumMet === 'boolean'
      ? built.meta.quorumMet
      : invited === 0
        ? true
        : (weightedVoted / invited) * 100 >= quorumPct;
  const consistency = built.meta.consistency ?? {
    condorcetWinnerExists: null,
    cycleDetected: null,
    topGapPct: 0
  };
  const explanation = buildExplanation(method, {
    validCount: filtered.length,
    invited,
    participationPct,
    ranking,
    meta: built.meta
  });
  const settingsSnapshot = normalizeSettings(settings);
  const integrity = buildIntegrity(decisionId, method, options, filtered, built, input.now, settingsSnapshot);

  return {
    method,
    counts: {
      participants: ballots.length,
      voted: filtered.length,
      weightedVoted,
      invited,
      participationPct,
      quorumMet
    },
    ranking,
    winners,
    winner,
    passed: built.meta.passed ?? null,
    pairwise: built.meta.pairwise ?? null,
    condorcet: built.meta.condorcet ?? null,
    consistency,
    explanation,
    integrity
  };
}

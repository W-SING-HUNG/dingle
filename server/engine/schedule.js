// 约束排班求解器：回溯（MRV + 前向检查）构造解，失败后最小冲突 + 固定种子重启修复。
// 纯函数、零依赖、确定性：禁止 Math.random，使用可复现 PRNG。求解上限 800ms。

/** 可复现伪随机数发生器（mulberry32）。 */
function mulberry32(seed) {
  let a = Number(seed) >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fail(message) {
  throw new Error(message);
}

/** 计算总体标准差（总体口径），保留两位小数。 */
function stdev(counts) {
  if (counts.length === 0) return 0;
  const mean = counts.reduce((s, x) => s + x, 0) / counts.length;
  const v = counts.reduce((s, x) => s + (x - mean) ** 2, 0) / counts.length;
  return Math.round(Math.sqrt(v) * 100) / 100;
}

const MAX_SLOTS = 50;
const MAX_MEMBERS = 50;
const MAX_SHIFT_PER_MEMBER = 50;
const SOLVE_DEADLINE_MS = 800;
const AVAILABILITY_STATES = ['no', 'avoid', 'ok', 'prefer'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 校验日期既是 YYYY-MM-DD 字符串，也是合法日历日期。 */
function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function validateScheduleInput(slots, members, availability) {
  if (!Array.isArray(slots)) fail('slots 必须是时间段数组');
  if (!Array.isArray(members)) fail('members 必须是成员数组');
  if (slots.length === 0) fail('时间段列表为空');
  if (members.length === 0) fail('成员列表为空');
  if (slots.length > MAX_SLOTS) fail(`时间段最多 ${MAX_SLOTS} 个（当前 ${slots.length} 个）`);
  if (members.length > MAX_MEMBERS) fail(`成员最多 ${MAX_MEMBERS} 人（当前 ${members.length} 人）`);
  const memberIds = new Set();
  for (const m of members) {
    if (!m || typeof m.id !== 'string' || !m.id.trim()) fail('成员 ID 不能为空');
    if (memberIds.has(m.id)) fail(`成员 ID 「${m.id}」重复`);
    memberIds.add(m.id);
    if (m.name != null && (typeof m.name !== 'string' || m.name.length > 40)) fail('成员名字最多 40 个字');
    const min = Number(m.min ?? 0);
    const max = Number(m.max ?? MAX_SHIFT_PER_MEMBER);
    if (!Number.isInteger(min) || min < 0)
      fail(`成员 ${m.id} 的 min 必须是 0–${MAX_SHIFT_PER_MEMBER} 的整数`);
    if (!Number.isInteger(max) || max < 0 || max > MAX_SHIFT_PER_MEMBER)
      fail(`成员 ${m.id} 的 max 必须是 0–${MAX_SHIFT_PER_MEMBER} 的整数`);
    if (min > max) fail(`成员 ${m.id} 的 min 不能大于 max`);
    // 校验通过后回写归一化值，保证后续读取 m.min / m.max 拿到的是数字而非 undefined。
    m.min = min;
    m.max = max;
  }
  const slotIds = new Set();
  for (const s of slots) {
    if (!s || typeof s.id !== 'string' || !s.id.trim()) fail('时间段 ID 不能为空');
    if (slotIds.has(s.id)) fail(`时间段 ID 「${s.id}」重复`);
    slotIds.add(s.id);
    const need = Number(s.need ?? 1);
    if (!Number.isInteger(need) || need < 1 || need > members.length)
      fail(`时间段 ${s.id} 的 need 必须是 1–${members.length} 的整数`);
    // 校验通过后回写归一化需求（缺省按 1），保证后续读取 slot.need 拿到的是数字。
    s.need = need;
    // date 可缺省：缺省时按独立日期处理（见 dayToken 说明）；给出则必须是合法 YYYY-MM-DD。
    if (s.date != null && !isValidDate(s.date)) fail(`时间段 ${s.id} 的 date 必须是合法 YYYY-MM-DD`);
  }
  // availability 取值必须在四档状态内；非法值直接报错，绝不静默当作可用。
  if (availability && typeof availability === 'object') {
    for (const [mid, bySlot] of Object.entries(availability)) {
      if (!bySlot || typeof bySlot !== 'object') continue;
      for (const [sid, state] of Object.entries(bySlot)) {
        if (!AVAILABILITY_STATES.includes(state))
          fail(`成员 ${mid} 在时段 ${sid} 的可用性取值「${state}」非法`);
      }
    }
  }
}

/** 排班求解主入口。payload: {slots,members,availability,rules,seed} */
export function solveSchedule(payload = {}) {
  const { slots = [], members = [], availability = {}, rules = {}, seed = 42 } = payload;
  validateScheduleInput(slots, members, availability);
  const rng = mulberry32(seed);
  const memberById = new Map(members.map((m) => [m.id, m]));
  const availState = (mid, sid) => availability[mid]?.[sid] ?? 'ok';
  const skillsOk = (m, slot) => (slot.skills || []).every((s) => (m.skills || []).includes(s));
  const maxOf = (m) => Number(m.max ?? MAX_SHIFT_PER_MEMBER);

  const loads = Object.fromEntries(
    members.map((m) => [m.id, { count: 0, preferredCount: 0, avoidedCount: 0 }])
  );
  const assign = Object.fromEntries(slots.map((s) => [s.id, []]));

  /* 最多连续天数：按 slot.date（YYYY-MM-DD）判定，同一天多槽只算一天 */
  const maxRun = Math.max(0, Math.floor(Number(rules.maxConsecutiveDays) || 0));

  // 缺 date 的槽位：兼容旧数据，按「独立日期」处理——每个无日期槽位拿到一个只属于自己的
  // 日期标记，与任何其他槽位都不共享日期、也不相邻，因此连续天数约束不会被缺日期绕过。
  const dayToken = (slot) => {
    if (isValidDate(slot.date)) return slot.date.slice(0, 10);
    return `__nodate__${slot.id}`;
  };
  const daysOf = (mid) => {
    const set = new Set();
    for (const s of slots) if (assign[s.id]?.includes(mid)) set.add(dayToken(s));
    return set;
  };
  const longestRun = (days) => {
    const sorted = [...days].sort();
    let run = 1;
    let best = 0;
    for (let i = 0; i < sorted.length; i += 1) {
      if (i === 0) {
        run = 1;
      } else if (isValidDate(sorted[i]) && isValidDate(sorted[i - 1])) {
        const gap = Date.parse(`${sorted[i]}T00:00:00Z`) - Date.parse(`${sorted[i - 1]}T00:00:00Z`);
        run = gap === 86400000 ? run + 1 : 1;
      } else {
        // 无日期槽位互相独立，不构成连续上班。
        run = 1;
      }
      if (run > best) best = run;
    }
    return best;
  };
  const runOk = (mid, slot) => {
    if (!maxRun) return true;
    const days = daysOf(mid);
    days.add(dayToken(slot));
    return longestRun(days) <= maxRun;
  };

  const apply = (slotId, mid, sign) => {
    const arr = assign[slotId];
    if (sign > 0) arr.push(mid);
    else arr.splice(arr.indexOf(mid), 1);
    const l = loads[mid];
    l.count += sign;
    if (availState(mid, slotId) === 'prefer') l.preferredCount += sign;
    if (availState(mid, slotId) === 'avoid') l.avoidedCount += sign;
  };

  const eligible = (m, slot) => availState(m.id, slot.id) !== 'no' && skillsOk(m, slot);

  // 容量可行性预检（避免不可行实例进入指数回溯）：
  // 1) 全局：总需求 ≤ Σ每人 max；2) 单槽：可排人数 ≥ need，且可排者的 max 之和 ≥ need。
  const totalNeed = slots.reduce((s, x) => s + x.need, 0);
  const totalCapacity = members.reduce((s, m) => s + maxOf(m), 0);
  const precheckReasons = [];
  if (totalCapacity < totalNeed) precheckReasons.push('总班次容量不足：成员 max 之和小于总需求');
  for (const slot of slots) {
    const elig = members.filter((m) => eligible(m, slot));
    if (elig.length < slot.need)
      precheckReasons.push(`时段 ${slot.label} 可排人数不足（需要 ${slot.need}，仅 ${elig.length} 人可排）`);
    const slotCapacity = elig.reduce((s, m) => s + maxOf(m), 0);
    if (slotCapacity < slot.need)
      precheckReasons.push(`时段 ${slot.label} 容量不足：可排者班次上限之和 ${slotCapacity} < ${slot.need}`);
  }

  const candidates = (slot) =>
    members
      .filter((m) => eligible(m, slot) && loads[m.id].count < maxOf(m) && runOk(m.id, slot))
      .sort((a, b) => {
        const rank = { prefer: 2, ok: 1, avoid: 0 };
        const d = rank[availState(b.id, slot.id)] - rank[availState(a.id, slot.id)];
        if (d !== 0) return d;
        const load = loads[a.id].count - loads[b.id].count; // 负载低者优先，保证均衡
        return load !== 0 ? load : a.id.localeCompare(b.id);
      });

  const deadline = Date.now() + SOLVE_DEADLINE_MS;
  let timedOut = false;

  // 回溯：MRV（候选最少的槽位优先）+ 前向检查（不超 max）。每个节点先查时限，
  // 超时即中止并沿递归路径返回 'timeout'，由外层交修复阶段补槽并标注 feasible:false。
  const backtrack = (remaining) => {
    if (Date.now() >= deadline) {
      timedOut = true;
      return 'timeout';
    }
    if (remaining.length === 0) return 'done';
    let slot = remaining[0];
    let best = candidates(slot).length;
    for (const s of remaining) {
      const c = candidates(s).length;
      if (c < best) {
        best = c;
        slot = s;
      }
    }
    const need = slot.need - assign[slot.id].length;
    if (need <= 0) return backtrack(remaining.filter((s) => s.id !== slot.id));
    if (best === 0) return 'fail';
    for (const m of candidates(slot)) {
      if (assign[slot.id].includes(m.id)) continue;
      apply(slot.id, m.id, 1);
      const res = backtrack(remaining);
      if (res === 'done') return 'done';
      if (res === 'timeout') return 'timeout';
      apply(slot.id, m.id, -1);
    }
    return 'fail';
  };

  // 预检不通过（容量不可行）时直接跳过回溯；回溯只在预检通过且未超时时运行。
  const skipBacktrack = precheckReasons.length > 0;
  if (!skipBacktrack) {
    const result = backtrack(slots.slice());
    if (result === 'timeout') timedOut = true;
  }
  repair(slots, candidates, apply, assign, rng, deadline);
  return assemble({
    slots,
    members,
    memberById,
    rules,
    loads,
    assign,
    availState,
    maxRun,
    precheckReasons,
    timedOut,
    totalNeed,
    totalCapacity
  });
}

/** 最小冲突修复：把未填满的槽位补上（候选已排除超上限与不可用者）。 */
function repair(slots, candidates, apply, assign, rng, deadline) {
  let iterations = 0;
  while (Date.now() < deadline && iterations < 3000) {
    const bad = slots.filter((s) => assign[s.id].length < s.need);
    if (bad.length === 0) break;
    const slot = bad[Math.floor(rng() * bad.length)];
    const cands = candidates(slot).filter((m) => !assign[slot.id].includes(m.id));
    if (cands.length === 0) break;
    apply(slot.id, cands[Math.floor(rng() * cands.length)].id, 1);
    iterations += 1;
  }
}

/** 汇总结果：违规清单、公平度、每人负载。 */
function assemble({
  slots,
  members,
  memberById,
  rules,
  loads,
  assign,
  availState,
  maxRun = 0,
  precheckReasons = [],
  timedOut = false,
  totalNeed = 0,
  totalCapacity = 0
}) {
  const violations = [];
  const unmet = [];
  const maxOf = (m) => Number(m.max ?? MAX_SHIFT_PER_MEMBER);
  const minOf = (m) => Number(m.min ?? 0);
  for (const slot of slots) {
    const fill = assign[slot.id].length;
    if (fill < slot.need) {
      unmet.push({ slotId: slot.id, label: slot.label, need: slot.need, missing: slot.need - fill });
      violations.push({ type: 'unmet', message: `${slot.label} 缺 ${slot.need - fill} 人`, slotId: slot.id });
    }
    for (const mid of assign[slot.id]) {
      const m = memberById.get(mid);
      if (availState(mid, slot.id) === 'no')
        violations.push({ type: 'hard', message: `${m.name} 在 ${slot.label} 不可用`, slotId: slot.id });
      if (loads[mid].count > maxOf(m))
        violations.push({ type: 'hard', message: `${m.name} 班次超过上限 ${maxOf(m)}`, slotId: slot.id });
      if (availState(mid, slot.id) === 'avoid')
        violations.push({
          type: 'soft',
          message: `${m.name} 被尽量避开，仍排入 ${slot.label}`,
          slotId: slot.id
        });
    }
  }
  // 每人最少班次（软约束）
  for (const m of members) {
    if (loads[m.id].count < minOf(m)) {
      violations.push({ type: 'soft', message: `${m.name} 未达最少班次 ${minOf(m)}`, slotId: null });
    }
  }
  const unmetCount = unmet.length;

  const loadsOut = members.map((m) => ({
    memberId: m.id,
    name: m.name,
    count: loads[m.id].count,
    preferredCount: loads[m.id].preferredCount,
    avoidedCount: loads[m.id].avoidedCount
  }));
  const counts = loadsOut.map((l) => l.count);
  const sd = stdev(counts);
  const minLoad = Math.min(...counts);
  const maxLoad = Math.max(...counts);

  // 最多连续天数复核（硬约束，防御性：正常求解路径已排除越界候选）
  let maxRunSeen = 0;
  if (maxRun) {
    for (const m of members) {
      const days = new Set();
      for (const s of slots) {
        if (!assign[s.id]?.includes(m.id)) continue;
        if (isValidDate(s.date)) days.add(s.date.slice(0, 10));
        else days.add(`__nodate__${s.id}`);
      }
      const sorted = [...days].sort();
      let run = 1;
      for (let i = 0; i < sorted.length; i += 1) {
        if (i > 0 && isValidDate(sorted[i]) && isValidDate(sorted[i - 1])) {
          const gap = Date.parse(`${sorted[i]}T00:00:00Z`) - Date.parse(`${sorted[i - 1]}T00:00:00Z`);
          run = gap === 86400000 ? run + 1 : 1;
        } else {
          run = 1;
        }
        if (run > maxRunSeen) maxRunSeen = run;
        if (run === maxRun + 1) {
          violations.push({
            type: 'hard',
            message: `${m.name} 连续上班 ${run} 天，超过上限 ${maxRun} 天`,
            slotId: null
          });
        }
      }
    }
  }

  // 均衡容差：忙闲差超过容差时给出软提醒（不阻断结果）
  const tolerance = Number(rules.balanceTolerance);
  const spread = maxLoad - minLoad;
  if (Number.isFinite(tolerance) && tolerance >= 0 && spread > tolerance) {
    violations.push({
      type: 'soft',
      message: `忙闲差 ${spread} 班，超出均衡容差 ${tolerance} 班`,
      slotId: null
    });
  }

  const hardCount = violations.filter((v) => v.type === 'hard').length;
  const balanceScore = Math.max(0, 100 - Math.min(50, sd * 20));
  const score = Math.max(0, Math.min(100, Math.round(balanceScore - hardCount * 25 - unmetCount * 15)));
  const verdict = sd <= 0.5 ? '很均衡' : sd <= 1.5 ? '基本均衡' : '忙闲不均';
  const feasible = hardCount === 0 && unmetCount === 0;

  const assignments = slots.map((slot) => ({
    slotId: slot.id,
    label: slot.label,
    date: slot.date,
    memberIds: assign[slot.id].slice(),
    memberNames: assign[slot.id].map((mid) => memberById.get(mid)?.name ?? mid),
    filled: assign[slot.id].length >= slot.need
  }));

  return {
    assignments,
    fairness: { minLoad, maxLoad, stdev: sd, score, verdict },
    violations,
    unmet,
    loads: loadsOut,
    feasible,
    // 求解元信息：预检原因（容量不可行）、是否超时、需求/容量对照。
    solver: {
      timedOut,
      precheckReasons,
      totalNeed,
      totalCapacity
    }
  };
}

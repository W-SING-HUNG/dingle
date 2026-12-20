// 公平分配引擎：AA 分账、权重分摊、物品分配、房租分摊。
// 金额一律用整数分，最大余数法保证合计精确；纯函数、零依赖、确定性。

function fail(message) {
  throw new Error(message);
}

/** 最大余数法：把 totalCents 按权重分到 n 份，返回每份整数分，合计严格等于总额。 */
function largestRemainder(totalCents, weights) {
  const n = weights.length;
  const totalWeight = weights.reduce((s, w) => s + w, 0);
  const raw = weights.map((w) => (totalCents * w) / totalWeight);
  const floors = raw.map((x) => Math.floor(x));
  let remainder = totalCents - floors.reduce((s, x) => s + x, 0);
  const order = raw
    .map((x, i) => ({ i, frac: x - Math.floor(x) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i)
    .map((x) => x.i);
  const shares = floors.slice();
  for (let k = 0; remainder > 0; k = (k + 1) % n) {
    shares[order[k]] += 1;
    remainder -= 1;
  }
  return shares;
}

/** 校验成员列表非空、标识唯一、名字可用，返回成员标识集合。 */
function checkMembers(members) {
  if (!Array.isArray(members) || members.length === 0) fail('成员列表为空');
  if (members.length > 100) fail('成员最多 100 人');
  const ids = members.map((m) => m.id);
  if (ids.some((id) => typeof id !== 'string' || id === '')) fail('成员标识不能为空');
  if (new Set(ids).size !== ids.length) fail('成员标识重复');
  for (const m of members) {
    if (m.name === undefined || m.name === null) continue;
    if (typeof m.name !== 'string') fail('成员名字必须是文本');
    if (m.name.length > 40) fail('成员名字最多 40 个字');
  }
  return new Set(ids);
}

/** 取成员显示名；缺省名字时回退占位名，不向用户暴露内部标识。 */
function memberNameOf(members, id) {
  return members.find((m) => m.id === id)?.name || '未命名成员';
}

/** 子集 DP 规模上限：非零净额成员超过该数量时回落贪心，避免指数开销。 */
const OPTIMAL_PARTITION_LIMIT = 18;

/** 子集 DP 求解墙钟预算（毫秒）：超时即停止搜索并回落贪心，避免同步阻塞过久。 */
const OPTIMAL_DP_BUDGET_MS = 400;

/**
 * 把净额非零的成员划分成最大数量的零和子集（每组内部自行轧平）。
 * 笔数下界 = 人数 − 组数；组数越多笔数越少。返回成员标识分组列表；
 * 超出求解预算时返回 null，由调用方回落贪心方案。
 */
function optimalZeroSumGroups(nonzero, budgetMs = OPTIMAL_DP_BUDGET_MS) {
  const n = nonzero.length;
  const total = 1 << n;
  const deadline = Date.now() + Math.max(0, Number(budgetMs) || 0);
  const sum = new Array(total).fill(0);
  for (let mask = 1; mask < total; mask += 1) {
    const lb = mask & -mask;
    const i = Math.round(Math.log2(lb));
    sum[mask] = sum[mask ^ lb] + nonzero[i].net;
  }
  // dp[mask]：划分 mask 内成员所能得到的最大零和组数；-1 表示不可行。
  const dp = new Array(total).fill(-1);
  const parent = new Array(total).fill(0);
  dp[0] = 0;
  for (let mask = 1; mask < total; mask += 1) {
    // 超时判断放在外层循环：超预算即放弃最优解，交调用方回落贪心。
    if (Date.now() >= deadline) return null;
    const lb = mask & -mask;
    const rest = mask ^ lb;
    for (let sub = rest; ; sub = (sub - 1) & rest) {
      const group = sub | lb;
      if (sum[group] === 0) {
        const prev = mask ^ group;
        if (dp[prev] >= 0 && dp[prev] + 1 > dp[mask]) {
          dp[mask] = dp[prev] + 1;
          parent[mask] = group;
        }
      }
      if (sub === 0) break;
    }
  }
  const groups = [];
  let mask = total - 1;
  while (mask) {
    const group = parent[mask];
    const ids = [];
    for (let i = 0; i < n; i += 1) if (group & (1 << i)) ids.push(nonzero[i].id);
    groups.push(ids);
    mask = mask ^ group;
  }
  return groups;
}

/** 贪心轧平：最大债务人配最大债权人，残余净额精确归零（笔数为上界）。 */
function greedySettle(members, net, nameOf, transfers) {
  const debtors = members.filter((m) => net[m.id] < 0).sort((a, b) => net[a.id] - net[b.id]);
  const creditors = members.filter((m) => net[m.id] > 0).sort((a, b) => net[b.id] - net[a.id]);
  let di = 0;
  let ci = 0;
  while (di < debtors.length && ci < creditors.length) {
    const d = debtors[di];
    const c = creditors[ci];
    const amount = Math.min(-net[d.id], net[c.id]);
    transfers.push({
      from: d.id,
      fromName: nameOf[d.id],
      to: c.id,
      toName: nameOf[c.id],
      amountCents: amount
    });
    net[d.id] += amount;
    net[c.id] -= amount;
    if (net[d.id] === 0) di += 1;
    if (net[c.id] === 0) ci += 1;
  }
}

/** 在一组零和成员内轧平：贪心配对债务人与债权人，金额为正整数分，残余净额精确归零。 */
function settleGroup(groupIds, netByMember, nameOf, transfers) {
  const balance = new Map(groupIds.map((id) => [id, netByMember[id]]));
  const debtors = groupIds.filter((id) => balance.get(id) < 0);
  const creditors = groupIds.filter((id) => balance.get(id) > 0);
  let di = 0;
  let ci = 0;
  while (di < debtors.length && ci < creditors.length) {
    const d = debtors[di];
    const c = creditors[ci];
    const amount = Math.min(-balance.get(d), balance.get(c));
    if (amount > 0) {
      transfers.push({
        from: d,
        fromName: nameOf[d],
        to: c,
        toName: nameOf[c],
        amountCents: amount
      });
    }
    balance.set(d, balance.get(d) + amount);
    balance.set(c, balance.get(c) - amount);
    if (balance.get(d) === 0) di += 1;
    if (balance.get(c) === 0) ci += 1;
  }
}

/**
 * AA 分账：最大余数法拆账 + 最小转账笔数求解生成转账清单。
 * @param {object} payload { members, expenses }；金额单位为整数分
 * @param {object} [options] { dpBudgetMs } 子集 DP 求解墙钟预算（毫秒）
 * @returns {object} 每人余额、转账清单、总额与是否给出最优笔数
 */
export function computeBill(payload, options = {}) {
  const { members = [], expenses = [] } = payload || {};
  const memberIds = checkMembers(members);
  if (!Array.isArray(expenses)) fail('支出列表格式不对');
  if (expenses.length > 500) fail('支出条目太多（最多 500 条）');
  const envBudget = Number(process.env.DINGLE_FAIRNESS_DP_BUDGET_MS);
  const dpBudgetMs =
    options.dpBudgetMs ?? (Number.isFinite(envBudget) && envBudget > 0 ? envBudget : OPTIMAL_DP_BUDGET_MS);
  const nameOf = Object.fromEntries(members.map((m) => [m.id, m.name]));
  const paid = Object.fromEntries(members.map((m) => [m.id, 0]));
  const owes = Object.fromEntries(members.map((m) => [m.id, 0]));
  let totalCents = 0;

  for (const exp of expenses) {
    const expName = exp.label || exp.id || '支出';
    if (!Number.isInteger(exp.amountCents) || exp.amountCents <= 0) fail('支出金额必须是正整数分');
    if (!memberIds.has(exp.payer)) fail(`支出「${expName}」的付款人不在成员列表内，请重新选择付款人`);
    if (!Array.isArray(exp.participants) || exp.participants.length === 0)
      fail(`支出「${expName}」缺少参与人`);
    for (const p of exp.participants) if (!memberIds.has(p)) fail(`支出「${expName}」的参与人不在成员列表内`);
    if (new Set(exp.participants).size !== exp.participants.length) fail(`支出「${expName}」参与人重复`);
    totalCents += exp.amountCents;
    paid[exp.payer] += exp.amountCents;
    const shares = largestRemainder(
      exp.amountCents,
      exp.participants.map(() => 1)
    );
    exp.participants.forEach((p, i) => {
      owes[p] += shares[i];
    });
  }

  const net = Object.fromEntries(members.map((m) => [m.id, paid[m.id] - owes[m.id]]));
  const nonzero = members.filter((m) => net[m.id] !== 0).map((m) => ({ id: m.id, net: net[m.id] }));

  const transfers = [];
  let optimalTransfers;
  if (nonzero.length <= 1) {
    optimalTransfers = true;
  } else if (nonzero.length <= OPTIMAL_PARTITION_LIMIT) {
    // 子集 DP 求最大零和分组，每组内轧平，转账笔数 = 人数 − 组数（最优）。
    const groups = optimalZeroSumGroups(nonzero, dpBudgetMs);
    if (groups === null) {
      // 超出求解预算：回落贪心轧平，不抛错，optimalTransfers 标记为 false。
      optimalTransfers = false;
      greedySettle(members, net, nameOf, transfers);
    } else {
      optimalTransfers = true;
      for (const group of groups) settleGroup(group, net, nameOf, transfers);
    }
  } else {
    // 规模超出 DP 上限：回落最大债务人配最大债权人贪心，笔数为上界（≤ 人数 − 1）。
    optimalTransfers = false;
    greedySettle(members, net, nameOf, transfers);
  }

  const balances = members.map((m) => ({
    id: m.id,
    name: m.name,
    paidCents: paid[m.id],
    owesCents: owes[m.id],
    netCents: paid[m.id] - owes[m.id]
  }));
  return {
    balances,
    transfers,
    totalCents,
    transferCount: transfers.length,
    // 小规模子集 DP 给出最优笔数；超规模回落贪心时为 false。
    optimalTransfers
  };
}

/**
 * 权重分摊：按权重比例分摊总额，最大余数法保证合计精确到分。
 * @param {object} payload { totalCents, members }；totalCents 单位为整数分
 * @returns {object} 每人分摊额、总额与轧平分差（恒为 0）
 */
export function computeShare(payload) {
  const { totalCents = 0, members = [] } = payload || {};
  checkMembers(members);
  if (!Number.isInteger(totalCents) || totalCents <= 0) fail('分摊总额必须是正整数分');
  const weights = members.map((m) => Number(m.weight ?? 1));
  if (weights.some((w) => !Number.isFinite(w) || w < 0)) fail('权重不能为负数');
  if (weights.reduce((s, w) => s + w, 0) <= 0) fail('权重全部为 0，无法分摊');
  const cents = largestRemainder(totalCents, weights);
  const shares = members.map((m, i) => ({
    id: m.id,
    name: m.name,
    cents: cents[i],
    pct: Math.round((cents[i] / totalCents) * 10000) / 100
  }));
  const reconcileCents = totalCents - cents.reduce((s, x) => s + x, 0);
  return { shares, totalCents, reconcileCents };
}

/**
 * 物品与座位分配：序列独裁，最受限（有偏好且名单最短）的成员先选，附零眼红（envy-free）检验。
 * @param {object} payload { items, members, preferences }
 * @returns {object} 分配结果、未分配物品、是否满足零眼红与中文说明
 */
export function computeAssign(payload) {
  const { items = [], members = [], preferences = {} } = payload || {};
  const memberIds = checkMembers(members);
  if (!Array.isArray(items) || items.length === 0) fail('物品列表为空');
  const itemIds = new Set(items.map((i) => i.id));
  if (itemIds.size !== items.length) fail('物品标识重复');
  const prefOf = {};
  for (const [mid, list] of Object.entries(preferences)) {
    if (!memberIds.has(mid)) fail('偏好所属成员不在成员列表内');
    if (!Array.isArray(list)) fail(`成员「${memberNameOf(members, mid)}」的偏好必须是物品列表`);
    if (list.some((id) => !itemIds.has(id)))
      fail(`成员「${memberNameOf(members, mid)}」偏好中包含不存在的物品`);
    if (new Set(list).size !== list.length) fail(`成员「${memberNameOf(members, mid)}」偏好列表包含重复物品`);
    prefOf[mid] = list;
  }
  // 先选：有偏好者按名单长度升序（最受限优先），其次无偏好者，同序按标识稳定排序
  const order = members.slice().sort((a, b) => {
    const pa = prefOf[a.id] || [];
    const pb = prefOf[b.id] || [];
    if ((pa.length === 0) !== (pb.length === 0)) return pa.length === 0 ? 1 : -1;
    if (pa.length !== pb.length) return pa.length - pb.length;
    return a.id.localeCompare(b.id);
  });

  const available = new Set(itemIds);
  const assigned = {}; // memberId -> itemId
  const assignments = [];
  for (const m of order) {
    const pref = prefOf[m.id] || [];
    const pick = pref.find((id) => available.has(id));
    if (pick) {
      available.delete(pick);
      assigned[m.id] = pick;
      const rank = pref.indexOf(pick) + 1;
      assignments.push({
        itemId: pick,
        label: items.find((i) => i.id === pick).label,
        memberId: m.id,
        memberName: m.name,
        rank
      });
    }
  }
  // 兜底：尚未分到物品的成员，按物品原始顺序补发剩余物品（无偏好/偏好落空者均有兜底）。
  const freeMembers = order.filter((m) => !assigned[m.id]);
  const remainingItems = [...itemIds].filter((id) => available.has(id));
  for (let k = 0; k < freeMembers.length && remainingItems.length; k += 1) {
    const itemId = remainingItems.shift();
    available.delete(itemId);
    assigned[freeMembers[k].id] = itemId;
    const item = items.find((i) => i.id === itemId);
    assignments.push({
      itemId,
      label: item.label,
      memberId: freeMembers[k].id,
      memberName: freeMembers[k].name,
      rank: null
    });
  }
  const unassigned = items.filter((i) => available.has(i.id)).map((i) => ({ itemId: i.id, label: i.label }));

  // 零眼红（envy-free）：不存在 i 更偏好 j 拿到的物品胜过自己拿到的物品。
  // 空手成员自己的物品记为无，偏好位次按 +∞ 处理：偏好清单中不含他人物品时不判眼红；
  // 偏好清单中含他人拿到的物品时，有限位次 < ∞，判为眼红。
  const rankIn = (mid, itemId) => {
    const pref = prefOf[mid] || [];
    const idx = pref.indexOf(itemId);
    return idx === -1 ? Number.POSITIVE_INFINITY : idx;
  };
  let envy = false;
  for (const i of members) {
    for (const j of members) {
      if (i.id === j.id || !assigned[j.id]) continue;
      const iHas = assigned[i.id];
      if (rankIn(i.id, assigned[j.id]) < rankIn(i.id, iHas)) {
        envy = true;
        break;
      }
    }
    if (envy) break;
  }
  const notes = [
    `按序列独裁顺序依次分配：${order.map((m) => memberNameOf(members, m.id)).join(' → ')}。`,
    envy
      ? '存在成员眼红他人拿到的物品，分配不满足零眼红。'
      : '无人眼红他人的物品，分配满足零眼红（envy-free）。',
    freeMembers.length > 0 ? '未凭偏好分到物品的成员已按物品顺序兜底补发。' : ''
  ].filter(Boolean);
  return { assignments, unassigned, envyFree: !envy, notes };
}

/**
 * 房租分摊：按房间价值权重 × 居住归属分摊到人，最大余数法精确到分。
 * @param {object} payload { rooms, members }；房间价值单位为整数分
 * @returns {object} 每人分摊额、总额与公平度分级
 */
export function computeRent(payload) {
  const { rooms = [], members = [] } = payload || {};
  const memberIds = checkMembers(members);
  if (!Array.isArray(rooms) || rooms.length === 0) fail('房间列表为空');
  for (const r of rooms) {
    if (!memberIds.has(r.occupantId)) fail(`房间「${r.label}」的居住人不在成员列表内`);
    if (!Number.isInteger(r.valueCents) || r.valueCents < 0) fail('房间价值必须是非负整数分');
  }
  const totalCents = rooms.reduce((s, r) => s + r.valueCents, 0);
  if (totalCents <= 0) fail('房租总额为 0，无法分摊');
  const weightOf = Object.fromEntries(members.map((m) => [m.id, 0]));
  for (const r of rooms) weightOf[r.occupantId] += r.valueCents;
  const weights = members.map((m) => weightOf[m.id]);
  const cents = largestRemainder(totalCents, weights);
  const shares = members.map((m, i) => ({
    id: m.id,
    name: m.name,
    cents: cents[i],
    pct: Math.round((cents[i] / totalCents) * 10000) / 100
  }));
  const equalPct = 100 / members.length;
  const maxDiffPct = Math.round(Math.max(...shares.map((s) => Math.abs(s.pct - equalPct))) * 10) / 10;
  // 人均占比偏差（百分点）分级：≤5 公平，5–15 略偏，>15 需协商。
  const verdict = maxDiffPct <= 5 ? '公平' : maxDiffPct <= 15 ? '略偏' : '需协商';
  return { shares, totalCents, fairness: { maxDiffPct, verdict } };
}

/**
 * 分配方案统一入口：按类型路由到对应算法。
 * @param {string} kind 分配类型：bill / share / assign / rent
 * @param {object} payload 对应算法的入参
 */
export function computeSplit(kind, payload) {
  switch (kind) {
    case 'bill':
      return computeBill(payload);
    case 'share':
      return computeShare(payload);
    case 'assign':
      return computeAssign(payload);
    case 'rent':
      return computeRent(payload);
    default:
      fail('未知分配类型');
  }
}

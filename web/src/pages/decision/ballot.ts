/**
 * 选票草稿：类型定义、回填、校验、payload 构造与集合/数组小工具。
 * 草稿为判别式联合，分支收窄由类型系统完成；守卫内部保留一次类型断言。
 */
import type { BallotPayload, BallotPayloadDraft, DecisionDTO, Method } from './types';

export type BallotDraft =
  | { kind: 'single'; selected: string | null }
  | { kind: 'approval'; selected: Set<string> }
  | { kind: 'ranking'; ranked: string[] }
  | { kind: 'score'; scores: Record<string, number> }
  | { kind: 'budget'; allocations: Record<string, number> }
  | { kind: 'yes_no'; choice: 'yes' | 'no' | 'abstain' | null };

const METHOD_KIND: Record<Method, BallotDraft['kind']> = {
  single_choice: 'single',
  approval: 'approval',
  ranking: 'ranking',
  score: 'score',
  budget: 'budget',
  yes_no: 'yes_no'
};

/** 运行时守卫：按判别式取出对应分支；校验通过后内部收窄一次返回。 */
export function pickDraft<K extends BallotDraft['kind']>(
  draft: BallotDraft,
  kind: K
): Extract<BallotDraft, { kind: K }> {
  if (draft.kind !== kind) throw new Error('选票草稿类型与投票方式不一致');
  return draft as Extract<BallotDraft, { kind: K }>;
}

function isNumberRecord(value: unknown): value is Record<string, number> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value as Record<string, unknown>).every((x) => typeof x === 'number')
  );
}

/** 把服务端回存的选票 payload 规整为缺项可选的草稿形态，字段类型逐项守卫。 */
function normalizePayload(raw: Record<string, unknown> | undefined): BallotPayloadDraft {
  if (!raw || typeof raw !== 'object') return {};
  const p: BallotPayloadDraft = {};
  const optionId = typeof raw.optionId === 'string' ? raw.optionId : undefined;
  if (optionId) p.optionId = optionId;
  if (Array.isArray(raw.optionIds)) {
    p.optionIds = raw.optionIds.filter((x): x is string => typeof x === 'string');
  }
  if (Array.isArray(raw.ranked)) {
    p.ranked = raw.ranked.filter((x): x is string => typeof x === 'string');
  }
  if (isNumberRecord(raw.scores)) p.scores = raw.scores;
  if (isNumberRecord(raw.allocations)) p.allocations = raw.allocations;
  if (raw.choice === 'yes' || raw.choice === 'no' || raw.choice === 'abstain') p.choice = raw.choice;
  return p;
}

/** 依据已存选票回填草稿；无已存选票时给各方法初始空态。 */
export function initDraft(d: DecisionDTO): BallotDraft {
  const p = normalizePayload(d.myBallot?.payload);
  switch (d.method) {
    case 'single_choice':
      return { kind: 'single', selected: p.optionId ?? null };
    case 'approval':
      return { kind: 'approval', selected: new Set(p.optionIds || []) };
    case 'ranking':
      return { kind: 'ranking', ranked: p.ranked?.length ? p.ranked : d.options.map((o) => o.id) };
    case 'score':
      return { kind: 'score', scores: p.scores ? { ...p.scores } : {} };
    case 'budget':
      return { kind: 'budget', allocations: p.allocations ? { ...p.allocations } : {} };
    case 'yes_no':
      return { kind: 'yes_no', choice: p.choice ?? null };
  }
}

/** 草稿补丁字段集合；补丁由调用方按当前分支构造，跨分支字段不会进入草稿。 */
export type DraftPatch = {
  selected?: string | null | Set<string>;
  ranked?: string[];
  scores?: Record<string, number>;
  allocations?: Record<string, number>;
  choice?: 'yes' | 'no' | 'abstain' | null;
};

/** 按草稿当前分支合并补丁；分支内字段缺省沿用草稿既有值。 */
export function patchDraft(d: BallotDraft, p: DraftPatch): BallotDraft {
  switch (d.kind) {
    case 'single':
      return { kind: 'single', selected: (p as { selected?: string | null }).selected ?? d.selected };
    case 'approval':
      return { kind: 'approval', selected: (p as { selected?: Set<string> }).selected ?? d.selected };
    case 'ranking':
      return { kind: 'ranking', ranked: (p as { ranked?: string[] }).ranked ?? d.ranked };
    case 'score':
      return { kind: 'score', scores: (p as { scores?: Record<string, number> }).scores ?? d.scores };
    case 'budget':
      return {
        kind: 'budget',
        allocations: (p as { allocations?: Record<string, number> }).allocations ?? d.allocations
      };
    case 'yes_no':
      return {
        kind: 'yes_no',
        choice: (p as { choice?: 'yes' | 'no' | 'abstain' | null }).choice ?? d.choice
      };
  }
}

/** 把已存选票回显成一句可读描述（本人选票卡片用）。 */
export function echoChoice(d: DecisionDTO, payload: BallotPayloadDraft): string {
  const byId = (id: string) => d.options.find((o) => o.id === id)?.label || id;
  switch (d.method) {
    case 'single_choice':
      return payload.optionId ? byId(payload.optionId) : '—';
    case 'approval':
      return (payload.optionIds || []).map(byId).join('、');
    case 'ranking':
      return (payload.ranked || []).map(byId).join(' > ');
    case 'score':
      return Object.entries(payload.scores || {})
        .map(([id, v]) => `${byId(id)} ${v}分`)
        .join('、');
    case 'budget':
      return Object.entries(payload.allocations || {})
        .map(([id, v]) => `${byId(id)} ${v}点`)
        .join('、');
    case 'yes_no': {
      const label = { yes: '赞成', no: '反对', abstain: '弃权' } as const;
      return payload.choice ? label[payload.choice] : '—';
    }
  }
}

/** 提交前本地校验；返回空串表示通过，否则返回面向用户的原因。 */
export function validateDraft(d: DecisionDTO, draft: BallotDraft): string | null {
  switch (d.method) {
    case 'single_choice': {
      const x = pickDraft(draft, 'single');
      return x.selected ? null : '请选择一个选项';
    }
    case 'approval': {
      const x = pickDraft(draft, 'approval');
      return x.selected.size > 0 ? null : '至少选择 1 个可接受的选项';
    }
    case 'ranking': {
      const x = pickDraft(draft, 'ranking');
      return x.ranked.length > 0 ? null : '排序结果不能为空';
    }
    case 'score': {
      const x = pickDraft(draft, 'score');
      const filled = Object.values(x.scores).some((v) => v != null && Number.isFinite(v));
      return filled ? null : '请为至少一个选项打分';
    }
    case 'budget': {
      const x = pickDraft(draft, 'budget');
      const total = Object.values(x.allocations).reduce((s, v) => s + Math.max(0, v || 0), 0);
      if (total > (d.settings.maxPoints || 100)) return '分配点数超出上限，请减少分配点数。';
      return null;
    }
    case 'yes_no': {
      const x = pickDraft(draft, 'yes_no');
      return x.choice ? null : '请选择表决态度';
    }
    default:
      return null;
  }
}

/** 草稿 → 后端选票 payload。 */
export function buildPayload(d: DecisionDTO, draft: BallotDraft): BallotPayload {
  switch (d.method) {
    case 'single_choice': {
      const x = pickDraft(draft, 'single');
      return { optionId: x.selected! };
    }
    case 'approval': {
      const x = pickDraft(draft, 'approval');
      return { optionIds: [...x.selected] };
    }
    case 'ranking': {
      const x = pickDraft(draft, 'ranking');
      return { ranked: [...x.ranked] };
    }
    case 'score': {
      const x = pickDraft(draft, 'score');
      const scores: Record<string, number> = {};
      for (const [id, v] of Object.entries(x.scores)) {
        if (Number.isInteger(v) && v >= 0 && v <= 100) scores[id] = v;
      }
      return { scores };
    }
    case 'budget': {
      const x = pickDraft(draft, 'budget');
      const allocations: Record<string, number> = {};
      for (const [id, v] of Object.entries(x.allocations)) {
        if (v > 0) allocations[id] = v;
      }
      return { allocations };
    }
    case 'yes_no': {
      const x = pickDraft(draft, 'yes_no');
      return { choice: x.choice! };
    }
  }
}

/**
 * 不可变切换集合成员：返回包含 / 不包含 id 的新集合，不修改入参。
 * @param {Set<string>} set 原集合
 * @param {string} id 元素标识
 * @returns {Set<string>} 新集合
 */
export function toggleSet(set: Set<string>, id: string): Set<string> {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/**
 * 不可变移动数组元素：返回把 from 位置元素移到 to 位置的新数组，不修改入参。
 * @param {T[]} arr 原数组
 * @param {number} from 原下标
 * @param {number} to 目标下标
 * @returns {T[]} 新数组
 */
export function moveItem<T>(arr: T[], from: number, to: number): T[] {
  const next = [...arr];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export { METHOD_KIND };

/**
 * 选票草稿：类型定义、回填、校验、payload 构造与集合/数组小工具。
 * 用判别式联合 + 运行时类型守卫收窄，避免在面板里手写 `as Extract`。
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

/** 运行时守卫：按判别式取出对应分支，类型收窄由编译器完成。 */
export function pickDraft<K extends BallotDraft['kind']>(
  draft: BallotDraft,
  kind: K
): Extract<BallotDraft, { kind: K }> {
  if (draft.kind !== kind) throw new Error('选票草稿类型与投票方式不一致');
  return draft as Extract<BallotDraft, { kind: K }>;
}

/** 依据已有选票回填草稿；没有历史选票时给各方法一个初始空态。 */
export function initDraft(d: DecisionDTO): BallotDraft {
  const p = (d.myBallot?.payload || {}) as BallotPayloadDraft;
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

export function toggleSet(set: Set<string>, id: string): Set<string> {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

export function moveItem<T>(arr: T[], from: number, to: number): T[] {
  const next = [...arr];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export { METHOD_KIND };

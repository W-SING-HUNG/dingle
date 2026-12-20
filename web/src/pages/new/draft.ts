/**
 * 新建决策向导的草稿状态与本地持久化。
 * 类型引用自 decision/types；示例数据只在用户点「填入示例」时注入，不作为默认草稿。
 */
import type { Anonymity, Method, Threshold } from '../decision/types';

export type EditorOption = { id: string; label: string; note: string };

export type DeadlineMode = 'none' | '1h' | '3h' | '24h' | '72h' | 'custom';

export type Draft = {
  title: string;
  description: string;
  method: Method;
  options: EditorOption[];
  anonymity: Anonymity;
  deadlineMode: DeadlineMode;
  deadlineCustom: string;
  allowChange: boolean;
  liveResult: boolean;
  quorumPct: number;
  threshold: Threshold;
  guestAllowed: boolean;
  maxPoints: number;
  spaceId: string;
};

export const DRAFT_KEY = 'dingle:new-decision:draft';

export const DEADLINE_HOURS: Record<Exclude<DeadlineMode, 'none' | 'custom'>, number> = {
  '1h': 1,
  '3h': 3,
  '24h': 24,
  '72h': 72
};

export const MIN_OPTIONS = (method: Method): number => (method === 'ranking' ? 3 : 2);
export const MAX_OPTIONS = 12;

/**
 * 按投票方法生成最小数量的空白选项集。
 * @param {Method} method 投票方法
 * @returns {EditorOption[]} 空白选项
 */
export function emptyOptions(method: Method): EditorOption[] {
  return Array.from({ length: MIN_OPTIONS(method) }, (_, i) => ({
    id: `o${i + 1}`,
    label: '',
    note: ''
  }));
}

/**
 * 返回新建决策的默认草稿初值。
 * @returns {Draft} 默认草稿
 */
export function defaultDraft(): Draft {
  return {
    title: '',
    description: '',
    method: 'single_choice',
    options: emptyOptions('single_choice'),
    anonymity: 'none',
    deadlineMode: 'none',
    deadlineCustom: '',
    allowChange: true,
    liveResult: true,
    quorumPct: 0,
    threshold: 'majority',
    guestAllowed: true,
    maxPoints: 100,
    spaceId: ''
  };
}

/** 从 localStorage 还原草稿；损坏或缺项时用默认草稿补齐 */
export function readDraft(): Draft {
  const fallback = defaultDraft();
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Draft>;
    const merged: Draft = { ...fallback, ...parsed };
    if (!Array.isArray(merged.options) || merged.options.length === 0) {
      merged.options = emptyOptions(merged.method);
    } else {
      merged.options = merged.options.map((o, i) => ({
        id: typeof o?.id === 'string' && o.id ? o.id : `o${i + 1}`,
        label: typeof o?.label === 'string' ? o.label : '',
        note: typeof o?.note === 'string' ? o.note : ''
      }));
    }
    return merged;
  } catch {
    return fallback;
  }
}

/**
 * 把草稿写入 localStorage；存储不可用时静默忽略，不影响提交。
 * @param {Draft} draft 当前草稿
 */
export function persistDraft(draft: Draft): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* 存储不可用时忽略，不影响提交 */
  }
}

/**
 * 清除 localStorage 中的草稿；存储不可用时静默忽略。
 */
export function clearDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* 忽略 */
  }
}

/** 截止时间 ISO；非法或不设截止时返回 null */
export function deadlineISO(mode: Draft['deadlineMode'], custom: string): string | null {
  if (mode === 'none') return null;
  if (mode === 'custom') {
    const d = new Date(custom);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const h = DEADLINE_HOURS[mode];
  return new Date(Date.now() + h * 3_600_000).toISOString();
}

/** 判断草稿是否完全为空（用于离开提示 / 示例填充判断） */
export function draftIsEmpty(draft: Draft): boolean {
  return (
    !draft.title.trim() &&
    !draft.description.trim() &&
    draft.options.every((o) => !o.label.trim() && !o.note.trim())
  );
}

/** 预置示例：仅在用户主动点「填入示例」时使用 */
export function sampleDraft(): Draft {
  return {
    ...defaultDraft(),
    title: '周五晚上聚餐选哪家',
    description: '部门周五聚餐，按大家的偏好投票决定，人数较多时取排名第一的选项。',
    method: 'single_choice',
    options: [
      { id: 'o1', label: '火锅', note: '人均约 90 元' },
      { id: 'o2', label: '烧烤', note: '人均约 70 元' },
      { id: 'o3', label: '日料', note: '人均约 120 元' }
    ],
    maxPoints: 100
  };
}

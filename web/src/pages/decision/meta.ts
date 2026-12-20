/**
 * 方法 / 设置的展示文案与元数据；文案使用通俗中文，不使用内部术语。
 */
import type { IconName } from '../../ui/Icon';
import type { Anonymity, DecisionStatus, Method, Result, Threshold } from './types';

export interface MethodMeta {
  label: string;
  icon: IconName;
  /** 一句话说明适用场景 */
  when: string;
  /** 简短算法说明 */
  algo: string;
}

export const METHOD_META: Record<Method, MethodMeta> = {
  single_choice: {
    label: '单选',
    icon: 'target',
    when: '选项互斥的单项表决，一人一票。',
    algo: '得票最多者为胜者'
  },
  approval: {
    label: '批准投票',
    icon: 'check',
    when: '多个选项均可接受时使用。',
    algo: '被批准次数最多者为胜者'
  },
  ranking: {
    label: '排序投票',
    icon: 'list',
    when: '选项超过 3 个、需避免分票时，由 Schulze 算法选出 Condorcet 胜者。',
    algo: 'Schulze 路径强度 + Copeland 并列次序'
  },
  score: {
    label: '评分',
    icon: 'star',
    when: '按 0–100 分评价各选项的偏好强度。',
    algo: '平均分 + 中位数聚合'
  },
  budget: {
    label: '预算投票',
    icon: 'wallet',
    when: '表达偏好强度，100 点自由分配（团建预算、精力分配）。',
    algo: '按获得点数累加排序'
  },
  yes_no: {
    label: '表决',
    icon: 'scale',
    when: '通过与不通过，可设法定人数与通过门槛。',
    algo: '赞成 / 反对 / 弃权，按门槛判定是否通过'
  }
};

export const METHOD_LIST = Object.keys(METHOD_META) as Method[];

export const ANONYMITY_META: Record<Anonymity, { label: string; hint: string }> = {
  none: { label: '名单公开', hint: '已投票与未投票成员对所有人可见' },
  partial: { label: '只公开票数', hint: '只显示聚合票数，不公开投票人身份' },
  full: { label: '完全匿名', hint: '连聚合结果里也不回传身份' }
};

export const THRESHOLD_META: Record<Threshold, string> = {
  majority: '相对多数（赞成最多即通过）',
  supermajority: '三分之二多数（赞成 ≥ 2/3）',
  unanimous: '全体一致（无人反对）'
};

export const STATUS_META: Record<
  DecisionStatus,
  { label: string; tone: 'default' | 'jade' | 'gold' | 'outline' }
> = {
  open: { label: '进行中', tone: 'jade' },
  closed: { label: '已结束', tone: 'default' },
  canceled: { label: '已取消', tone: 'outline' }
};

/**
 * 算法中文名（结果页「怎么算出来的」展示）。
 * @param result 决策结果，取其完整性记录中的算法标识。
 */
export function algorithmName(result: Result): string {
  const map: Record<string, string> = {
    schulze: 'Schulze 路径强度法',
    plurality: '多数票制',
    borda: 'Borda 计分',
    yes_no: '表决门槛判定',
    approval: '批准投票计数',
    single_choice: '多数票制',
    score: '平均分聚合',
    budget: '预算点数累加'
  };
  return map[result.integrity?.algorithm] || result.method;
}

/**
 * 取结果中胜者的展示名，兼容并列与 winner=null。
 * @param result 决策结果。
 * @param options 选项列表，用于把选项标识映射为展示名。
 */
export function winnerLabels(result: Result, options: { id: string; label: string }[]): string[] {
  if (result.winners && result.winners.length) {
    return result.winners.map((id) => options.find((o) => o.id === id)?.label || id);
  }
  if (result.winner) {
    return [options.find((o) => o.id === result.winner)?.label || result.winner];
  }
  return [];
}

/**
 * 结果页一句话副标题：参与人数、有效票数与胜者结论。
 * @param result 决策结果。
 */
export function verdictSubtitle(result: Result): string {
  const c = result.counts;
  const parts: string[] = [];
  if (c.invited > 0) parts.push(`${c.invited} 人受邀`);
  parts.push(`${c.participants} 人参与`);
  if (c.voted !== c.participants) parts.push(`${c.voted} 票有效`);
  const expl = result.explanation || [];
  const last = expl.find((e) => e.includes('胜出') || e.includes('击败') || e.includes('赞成'));
  if (last) parts.push(last);
  return parts.join('，');
}

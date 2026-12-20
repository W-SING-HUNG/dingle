/**
 * 排班域纯函数：空草稿 / 示例草稿、日期标签、payload 组装、回填与校验。
 * 不依赖 React，便于按函数单独核对与回归。
 */
import type { IconName } from '../../ui/Icon';
import type { Avail, SchedDraft, SchedMember, SchedPayload, SchedRules, SchedSlot } from './types';

/** 可用性状态在点击循环切换中的先后顺序。 */
export const AVAIL_ORDER: Avail[] = ['ok', 'prefer', 'avoid', 'no'];

/** 各可用性状态的展示文案与图标。 */
export const AVAIL_META: Record<Avail, { label: string; icon: IconName }> = {
  ok: { label: '可', icon: 'check' },
  prefer: { label: '优先', icon: 'star' },
  avoid: { label: '避开', icon: 'alert' },
  no: { label: '不可用', icon: 'x-circle' }
};

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * 日期字符串（YYYY-MM-DD）换算为「月/日 周几」的展示标签。
 * 空日期返回「未排期」；非法日期原样返回。
 */
export function slotLabel(date: string): string {
  if (!date) return '未排期';
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
  return `${d.getMonth() + 1}/${d.getDate()} ${wd}`;
}

function seedDates(): string[] {
  const out: string[] = [];
  const d = new Date();
  for (let i = 0; i < 7; i += 1) {
    const t = new Date(d);
    t.setDate(d.getDate() + i);
    out.push(`${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`);
  }
  return out;
}

/** 新建排班的空草稿：不预填成员、时段或示例可用性。 */
export function emptyDraft(): SchedDraft {
  return {
    members: [],
    slots: [],
    availability: {},
    rules: { maxConsecutiveDays: 2, balanceTolerance: 1 }
  };
}

/** 一键带出的完整示例（仅在用户点击「填入示例」后进入草稿）。 */
export function sampleDraft(): SchedDraft {
  const dates = seedDates();
  const members: SchedMember[] = [
    { id: 'm1', name: '阿航', min: 1, max: 3 },
    { id: 'm2', name: '小妙', min: 1, max: 3 },
    { id: 'm3', name: '阿杰', min: 1, max: 3 },
    { id: 'm4', name: '小琳', min: 1, max: 3 }
  ];
  const slots: SchedSlot[] = dates.map((date, i) => ({
    id: `s${i}`,
    date,
    need: 1,
    skills: []
  }));
  const availability: SchedDraft['availability'] = {};
  for (const m of members) {
    availability[m.id] = {};
    for (const s of slots) availability[m.id][s.id] = 'ok';
  }
  return {
    members,
    slots,
    availability,
    rules: { maxConsecutiveDays: 2, balanceTolerance: 1 }
  };
}

/** 按 AVAIL_ORDER 循环取下一个可用性状态。 */
export function nextAvail(cur: Avail): Avail {
  return AVAIL_ORDER[(AVAIL_ORDER.indexOf(cur) + 1) % AVAIL_ORDER.length];
}

/**
 * 把草稿组装为求解 payload；slot.label 由日期派生，供结果与回显使用。
 * @param d 编辑态草稿
 */
export function buildPayload(d: SchedDraft): SchedPayload {
  return {
    slots: d.slots.map((s) => ({
      id: s.id,
      label: slotLabel(s.date),
      date: s.date,
      need: s.need,
      skills: s.skills
    })),
    members: d.members.map((m) => ({ id: m.id, name: m.name, min: m.min, max: m.max })),
    availability: d.availability,
    rules: {
      maxConsecutiveDays: d.rules.maxConsecutiveDays,
      balanceTolerance: d.rules.balanceTolerance
    }
  };
}

/**
 * 已存排班 payload 回填草稿；缺字段回落为空结构与默认规则值。
 * @param payload 服务端回读的 payload
 */
export function draftFromPayload(payload: SchedPayload): SchedDraft {
  const slots: SchedSlot[] = (payload.slots || []).map((s) => ({
    id: s.id,
    date: s.date,
    need: s.need,
    skills: [...(s.skills || [])]
  }));
  const members: SchedMember[] = (payload.members || []).map((m) => ({
    id: m.id,
    name: m.name,
    min: m.min ?? 0,
    max: m.max ?? 3
  }));
  const availability = structuredClone(payload.availability || {});
  const rules: SchedRules = {
    maxConsecutiveDays: payload.rules?.maxConsecutiveDays ?? 2,
    balanceTolerance: payload.rules?.balanceTolerance ?? 1
  };
  return { slots, members, availability, rules };
}

/** 保存前的前端校验：与后端求解口径对齐。 */
export function validateDraft(d: SchedDraft): string | null {
  if (d.members.length === 0) return '请添加成员';
  if (d.slots.length === 0) return '请添加时间段';
  if (d.members.some((m) => m.min > m.max)) return '存在成员的最少班次多于最多班次，请调整';
  return null;
}

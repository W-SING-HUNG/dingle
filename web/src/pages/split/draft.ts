/**
 * 分账域纯函数：空草稿 / 示例草稿、元分换算、payload 组装、回填与校验。
 * 不依赖 React，便于按函数单独核对与回归。
 */
import type {
  AssignPayload,
  BillPayload,
  Draft,
  Kind,
  RentPayload,
  SharePayload,
  SplitPayload
} from './types';

/** 四类分配方式的展示名，与编辑器分段、工具栏选项一一对应。 */
export const KIND_LABEL: Record<Kind, string> = {
  bill: 'AA 分账',
  share: '权重分摊',
  assign: '物品分配',
  rent: '房租分摊'
};

/** 新建方案的空草稿：不预填任何成员、支出或示例金额。 */
export function emptyDraft(): Draft {
  return {
    bill: { members: [], expenses: [] },
    share: { totalYuan: '', unit: '', members: [] },
    assign: { items: [], members: [], preferences: {} },
    rent: { rooms: [], members: [] }
  };
}

/** 一键带出的完整示例（仅在用户点击「填入示例」后进入草稿）。 */
export function sampleDraft(): Draft {
  return {
    bill: {
      members: [
        { id: 'm1', name: '阿航' },
        { id: 'm2', name: '小妙' },
        { id: 'm3', name: '阿杰' }
      ],
      expenses: [
        {
          id: 'e1',
          label: '火锅晚饭',
          payer: 'm1',
          amountYuan: '120.00',
          participants: ['m1', 'm2', 'm3']
        },
        {
          id: 'e2',
          label: '奶茶',
          payer: 'm2',
          amountYuan: '60.00',
          participants: ['m1', 'm2']
        }
      ]
    },
    share: {
      totalYuan: '1000.00',
      unit: '月租',
      members: [
        { id: 'm1', name: '阿航', weight: '1.0' },
        { id: 'm2', name: '小妙', weight: '1.5' },
        { id: 'm3', name: '阿杰', weight: '1.0' }
      ]
    },
    assign: {
      items: [
        { id: 'i1', label: '座位 1' },
        { id: 'i2', label: '座位 2' },
        { id: 'i3', label: '座位 3' }
      ],
      members: [
        { id: 'm1', name: '阿航' },
        { id: 'm2', name: '小妙' },
        { id: 'm3', name: '阿杰' }
      ],
      preferences: {
        m1: ['i1', 'i2'],
        m2: ['i2', 'i1'],
        m3: ['i3', 'i1']
      }
    },
    rent: {
      rooms: [
        { id: 'r1', label: '主卧', valueYuan: '3000.00', occupantId: 'm1' },
        { id: 'r2', label: '次卧', valueYuan: '2000.00', occupantId: 'm2' }
      ],
      members: [
        { id: 'm1', name: '阿航' },
        { id: 'm2', name: '小妙' },
        { id: 'm3', name: '阿杰' }
      ]
    }
  };
}

/** 编辑器里的元字符串 → 分（整数）。 */
export function centsOf(yuan: string | number | null | undefined): number {
  const v = Number(yuan);
  if (!Number.isFinite(v) || v <= 0) return 0;
  return Math.round(v * 100);
}

/** 分 → 回填编辑器的元字符串（两位小数）。分不是元，必须先除以 100。 */
export function yuanOfCents(cents: unknown): string {
  const v = Number(cents);
  const safe = Number.isFinite(v) && v > 0 ? v : 0;
  return (safe / 100).toFixed(2);
}

export type SplitBuildPayload = BillPayload | SharePayload | AssignPayload | RentPayload;

/**
 * 按分配方式把草稿换算为提交 payload；金额以元字符串换算为分整数。
 * @param kind 当前分配方式
 * @param d 编辑态草稿
 */
export function buildPayload(kind: Kind, d: Draft): SplitBuildPayload {
  if (kind === 'bill') {
    return {
      currency: 'CNY',
      members: d.bill.members.map((m) => ({ id: m.id, name: m.name })),
      expenses: d.bill.expenses.map((e) => ({
        id: e.id,
        label: e.label.trim() || '未命名支出',
        payer: e.payer,
        amountCents: centsOf(e.amountYuan),
        participants: e.participants
      }))
    };
  }
  if (kind === 'share') {
    return {
      totalCents: centsOf(d.share.totalYuan),
      unit: d.share.unit.trim() || '费用',
      members: d.share.members.map((m) => ({
        id: m.id,
        name: m.name,
        weight: Number(m.weight) > 0 ? Number(m.weight) : 1
      }))
    };
  }
  if (kind === 'assign') {
    return {
      items: d.assign.items.map((i) => ({ id: i.id, label: i.label })),
      members: d.assign.members.map((m) => ({ id: m.id, name: m.name })),
      preferences: d.assign.preferences
    };
  }
  return {
    rooms: d.rent.rooms.map((r) => ({
      id: r.id,
      label: r.label.trim() || '未命名房间',
      valueCents: centsOf(r.valueYuan),
      occupantId: r.occupantId
    })),
    members: d.rent.members.map((m) => ({ id: m.id, name: m.name }))
  };
}

/**
 * 已保存方案的 payload 回填草稿；缺字段回落为空结构，不混入示例数据。
 * @param kind 已存方案的分配方式
 * @param payload 服务端回读的 payload，可能为 null 或缺字段
 */
export function draftFromPayload(kind: Kind, payload: SplitPayload | null | undefined): Draft {
  const d = emptyDraft();
  if (!payload) return d;
  if (kind === 'bill') {
    const p: Partial<BillPayload> = payload;
    d.bill.members = (p.members || []).map((m) => ({ id: m.id, name: m.name || '' }));
    d.bill.expenses = (p.expenses || []).map((e) => ({
      id: e.id,
      label: e.label || '',
      payer: e.payer,
      amountYuan: yuanOfCents(e.amountCents),
      participants: [...(e.participants || [])]
    }));
  } else if (kind === 'share') {
    const p: Partial<SharePayload> = payload;
    d.share.totalYuan = yuanOfCents(p.totalCents);
    d.share.unit = p.unit || '';
    d.share.members = (p.members || []).map((m) => ({
      id: m.id,
      name: m.name || '',
      weight: String(m.weight ?? 1)
    }));
  } else if (kind === 'assign') {
    const p: Partial<AssignPayload> = payload;
    d.assign.items = (p.items || []).map((i) => ({ id: i.id, label: i.label || '' }));
    d.assign.members = (p.members || []).map((m) => ({ id: m.id, name: m.name || '' }));
    d.assign.preferences = structuredClone(p.preferences || {});
  } else if (kind === 'rent') {
    const p: Partial<RentPayload> = payload;
    d.rent.rooms = (p.rooms || []).map((r) => ({
      id: r.id,
      label: r.label || '',
      valueYuan: yuanOfCents(r.valueCents),
      occupantId: r.occupantId
    }));
    d.rent.members = (p.members || []).map((m) => ({ id: m.id, name: m.name || '' }));
  }
  return d;
}

/** 保存前的前端校验：与后端引擎的失败口径对齐，错误文案指向具体记录。 */
export function validateDraft(kind: Kind, d: Draft): string | null {
  if (kind === 'bill') {
    if (d.bill.members.length === 0) return '请添加参与成员';
    if (d.bill.expenses.length === 0) return '请至少添加一条支出记录';
    for (const e of d.bill.expenses) {
      const label = e.label.trim() || '未命名支出';
      const amt = Number(e.amountYuan);
      if (!Number.isFinite(amt) || amt <= 0) return `支出「${label}」的金额须大于 0`;
      if (!e.payer || !d.bill.members.some((m) => m.id === e.payer))
        return `支出「${label}」的付款人不在成员列表中`;
      if (e.participants.length === 0) return `支出「${label}」尚未选择参与人`;
    }
    return null;
  }
  if (kind === 'share') {
    if (d.share.members.length === 0) return '请添加参与成员';
    if (!(Number(d.share.totalYuan) > 0)) return '总额须大于 0';
    if (d.share.members.every((m) => Number(m.weight) <= 0)) return '权重不能全部为 0';
    return null;
  }
  if (kind === 'assign') {
    if (d.assign.members.length === 0) return '请添加参与成员';
    if (d.assign.items.length === 0) return '请至少添加一件待分配物品';
    return null;
  }
  if (d.rent.rooms.length === 0) return '请添加房间';
  if (d.rent.members.length === 0) return '请添加居住成员';
  const total = d.rent.rooms.reduce((s, r) => s + (Number(r.valueYuan) || 0), 0);
  if (!(total > 0)) return '房租总额须大于 0';
  return null;
}

/**
 * 公平分配（分账 / 分摊 / 物品分配 / 房租）的前端类型。
 * 与 server/engine/fairness.js 的输出字段一一对应，避免页面里出现 any。
 */

export type Kind = 'bill' | 'share' | 'assign' | 'rent';

/* ------------------------------ 编辑态草稿 ------------------------------ */

export interface BillMember {
  id: string;
  name: string;
}

export interface BillExpense {
  id: string;
  label: string;
  payer: string;
  amountYuan: string;
  participants: string[];
}

export interface ShareMember extends BillMember {
  /** 输入框里的原始文本，避免把用户正在输入的 0. 直接转成数字 */
  weight: string;
}

export interface AssignItem {
  id: string;
  label: string;
}

export interface Room {
  id: string;
  label: string;
  valueYuan: string;
  occupantId: string;
}

export interface Draft {
  bill: { members: BillMember[]; expenses: BillExpense[] };
  share: { totalYuan: string; unit: string; members: ShareMember[] };
  assign: { items: AssignItem[]; members: BillMember[]; preferences: Record<string, string[]> };
  rent: { rooms: Room[]; members: BillMember[] };
}

/* ------------------------------ 提交的 payload ------------------------------ */

export interface BillPayload {
  currency?: string;
  members: BillMember[];
  expenses: { id: string; label: string; payer: string; amountCents: number; participants: string[] }[];
}

export interface SharePayload {
  totalCents: number;
  unit?: string;
  members: (BillMember & { weight?: number })[];
}

export interface AssignPayload {
  items: AssignItem[];
  members: BillMember[];
  preferences: Record<string, string[]>;
}

export interface RentPayload {
  rooms: { id: string; label: string; valueCents: number; occupantId: string }[];
  members: BillMember[];
}

/** 服务端回读的 payload：按 kind 收窄后再用。 */
export type SplitPayload = Partial<BillPayload & SharePayload & AssignPayload & RentPayload>;

/* ------------------------------ 计算结果 ------------------------------ */

export interface ShareLine {
  id: string;
  name: string;
  cents: number;
  pct: number;
}

export interface BillResult {
  balances: { id: string; name: string; paidCents: number; owesCents: number; netCents: number }[];
  transfers: { from: string; fromName: string; to: string; toName: string; amountCents: number }[];
  totalCents: number;
  transferCount: number;
}

export interface ShareResult {
  shares: ShareLine[];
  totalCents: number;
  reconcileCents: number;
}

export interface AssignResult {
  assignments: { itemId: string; label: string; memberId: string; memberName: string; rank: number }[];
  unassigned: { itemId: string; label: string }[];
  envyFree: boolean;
  notes: string[];
}

export interface RentResult {
  shares: ShareLine[];
  totalCents: number;
  fairness: { maxDiffPct: number; verdict: string };
}

export type SplitResult = BillResult | ShareResult | AssignResult | RentResult;

/** 已保存方案的元信息 */
export interface SplitDTO {
  id: string;
  kind: Kind;
  title: string;
  payload: SplitPayload;
  result: SplitResult | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * 排班求解的前端类型，与 server/engine/schedule.js 的输出对齐。
 */

export type Avail = 'ok' | 'prefer' | 'avoid' | 'no';

export interface SchedMember {
  id: string;
  name: string;
  min: number;
  max: number;
}

export interface SchedSlot {
  id: string;
  date: string;
  need: number;
  skills: string[];
  /** payload 中由日期派生的展示标签；草稿行不携带，由 buildPayload 写入 */
  label?: string;
}

export interface SchedRules {
  maxConsecutiveDays: number;
  balanceTolerance: number;
}

export interface SchedDraft {
  members: SchedMember[];
  slots: SchedSlot[];
  availability: Record<string, Record<string, Avail>>;
  rules: SchedRules;
}

export interface SchedPayload {
  members: SchedMember[];
  slots: SchedSlot[];
  availability: Record<string, Record<string, Avail>>;
  rules: SchedRules;
}

export interface SchedAssignment {
  slotId: string;
  label: string;
  date: string;
  memberIds: string[];
  memberNames: string[];
  filled: boolean;
}

export interface SchedLoad {
  memberId: string;
  name: string;
  count: number;
  preferredCount: number;
  avoidedCount: number;
}

export interface SchedViolation {
  type: 'hard' | 'soft' | 'unmet';
  message: string;
  slotId?: string | null;
}

export interface SchedUnmet {
  slotId: string;
  label: string;
  need: number;
  missing: number;
}

export interface SchedFairness {
  minLoad: number;
  maxLoad: number;
  stdev: number;
  score: number;
  verdict: string;
}

export interface SchedResult {
  assignments: SchedAssignment[];
  fairness: SchedFairness;
  violations: SchedViolation[];
  unmet: SchedUnmet[];
  loads: SchedLoad[];
  feasible: boolean;
}

/** 已保存排班的元信息 */
export interface ScheduleDTO {
  id: string;
  title: string;
  payload: SchedPayload;
  result: SchedResult | null;
  createdAt: string;
  updatedAt: string;
}

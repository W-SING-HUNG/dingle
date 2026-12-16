/**
 * 格式化工具：中文时间、金额、百分比、时长。
 */

const pad = (n: number) => String(n).padStart(2, '0');

export function fmtDateTime(iso?: string | null, { withYear = false } = {}) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const now = new Date();
  const sameYear = d.getFullYear() === now.getFullYear();
  const y = withYear || !sameYear ? `${d.getFullYear()}年` : '';
  return `${y}${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fmtDate(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function fmtTime(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fmtRelative(iso?: string | null) {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '—';
  const diff = Date.now() - t;
  const abs = Math.abs(diff);
  const future = diff < 0;
  const unit = (n: number, label: string) => (future ? `${n}${label}后` : `${n}${label}前`);
  if (abs < 60_000) return '刚刚';
  if (abs < 3_600_000) return unit(Math.floor(abs / 60_000), '分钟');
  if (abs < 86_400_000) return unit(Math.floor(abs / 3_600_000), '小时');
  if (abs < 7 * 86_400_000) return unit(Math.floor(abs / 86_400_000), '天');
  return fmtDate(iso);
}

/** 1200 → ¥12.00 */
export function fmtCents(cents?: number | null, currency = '¥') {
  if (cents == null || Number.isNaN(Number(cents))) return '—';
  const v = Number(cents) / 100;
  return `${currency}${v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** 1200 → 12（无小数）；1234 → 12.34 */
export function fmtYuan(cents?: number | null) {
  if (cents == null) return '—';
  const v = Number(cents) / 100;
  return Number.isInteger(v) ? v.toLocaleString('zh-CN') : v.toFixed(2);
}

export function pct(v?: number | null, digits = 0) {
  if (v == null || Number.isNaN(Number(v))) return '—';
  return `${Number(v).toFixed(digits)}%`;
}

/** 小时数 → 「3 小时 20 分」 */
export function fmtDuration(hours?: number | null) {
  if (!hours || hours <= 0) return '—';
  if (hours < 1) return `${Math.round(hours * 60)} 分钟`;
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  if (h >= 24) {
    const d = Math.floor(h / 24);
    return `${d} 天${h % 24 ? ` ${h % 24} 小时` : ''}`;
  }
  return m ? `${h} 小时 ${m} 分` : `${h} 小时`;
}

/** 倒计时文本，expired 时返回 null */
export function countdownText(target?: string | null) {
  if (!target) return null;
  const ms = new Date(target).getTime() - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return null;
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d} 天 ${h} 小时`;
  if (h > 0) return `${h} 小时 ${m} 分`;
  if (m > 0) return `${m} 分 ${pad(sec)} 秒`;
  return `${sec} 秒`;
}

export function initials(name?: string | null) {
  if (!name) return '匿';
  const trimmed = String(name).trim();
  if (!trimmed) return '匿';
  // 中文取最后一个字（更像称呼），英文取首字母
  if (/[\u4e00-\u9fa5]/.test(trimmed)) return trimmed.slice(-1);
  return trimmed.slice(0, 1).toUpperCase();
}

/** 头像配色：与设计系统一致的 8 色 */
export const AVATAR_COLORS = [
  '#c8341f',
  '#0f6b57',
  '#1f4f8a',
  '#a5762a',
  '#7a3b8f',
  '#2a6b7a',
  '#8a3b2a',
  '#4a5a2a'
];

export function avatarColor(seed?: string | null) {
  const key = String(seed || 'd1');
  if (key.startsWith('d') && /^d[1-8]$/.test(key)) return AVATAR_COLORS[Number(key.slice(1)) - 1];
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) % 9973;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function boolText(v: unknown) {
  return v ? '是' : '否';
}

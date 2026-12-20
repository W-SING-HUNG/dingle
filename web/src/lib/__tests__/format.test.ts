import { describe, expect, it } from 'vitest';
import {
  avatarColor,
  AVATAR_COLORS,
  boolText,
  countdownText,
  fmtCents,
  fmtDate,
  fmtDateTime,
  fmtDuration,
  fmtRelative,
  fmtTime,
  fmtYuan,
  initials,
  pct
} from '../format';

describe('fmtDate', () => {
  it('空值 / 非法日期返回「—」', () => {
    expect(fmtDate(undefined)).toBe('—');
    expect(fmtDate(null)).toBe('—');
    expect(fmtDate('not-a-date')).toBe('—');
  });

  it('合法日期格式化为「M月D日」', () => {
    expect(fmtDate('2026-03-09T10:20:00.000Z')).toMatch(/月\d+日/);
    expect(fmtDate('2026-03-09T10:20:00.000Z')).toBe('3月9日');
  });
});

describe('fmtTime', () => {
  it('空值 / 非法返回「—」', () => {
    expect(fmtTime('')).toBe('—');
    expect(fmtTime('bad')).toBe('—');
  });

  it('补零输出 HH:mm', () => {
    expect(fmtTime('2026-03-09T08:05:00')).toBe('08:05');
  });
});

describe('fmtDateTime', () => {
  it('空值 / 非法返回「—」', () => {
    expect(fmtDateTime(null)).toBe('—');
    expect(fmtDateTime('nope')).toBe('—');
  });

  it('withYear 时带年份，否则同年省略年份', () => {
    const now = new Date();
    const iso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 30).toISOString();
    expect(fmtDateTime(iso)).not.toContain(String(now.getFullYear()));
    expect(fmtDateTime(iso, { withYear: true })).toContain(String(now.getFullYear()));
  });
});

describe('fmtRelative', () => {
  it('空值 / 非法返回「—」', () => {
    expect(fmtRelative(undefined)).toBe('—');
    expect(fmtRelative('xx')).toBe('—');
  });

  it('一分钟内返回「刚刚」', () => {
    expect(fmtRelative(new Date(Date.now() - 12_000).toISOString())).toBe('刚刚');
  });

  it('过去时间按分钟 / 小时 / 天前缀「前」', () => {
    expect(fmtRelative(new Date(Date.now() - 5 * 60_000).toISOString())).toBe('5分钟前');
    expect(fmtRelative(new Date(Date.now() - 3 * 3_600_000).toISOString())).toBe('3小时前');
    expect(fmtRelative(new Date(Date.now() - 2 * 86_400_000).toISOString())).toBe('2天前');
  });

  it('未来时间用「后」', () => {
    expect(fmtRelative(new Date(Date.now() + 4 * 60_000).toISOString())).toBe('4分钟后');
  });

  it('超过 7 天回退为日期', () => {
    const old = new Date(Date.now() - 10 * 86_400_000).toISOString();
    expect(fmtRelative(old)).toBe(fmtDate(old));
  });
});

describe('fmtCents', () => {
  it('空值 / 非数字返回「—」', () => {
    expect(fmtCents(null)).toBe('—');
    expect(fmtCents(undefined)).toBe('—');
    expect(fmtCents(Number.NaN)).toBe('—');
  });

  it('分转元，保留两位小数', () => {
    expect(fmtCents(1205)).toBe('¥12.05');
    expect(fmtCents(0)).toBe('¥0.00');
  });
});

describe('fmtYuan', () => {
  it('空值返回「—」', () => {
    expect(fmtYuan(null)).toBe('—');
    expect(fmtYuan(undefined)).toBe('—');
  });

  it('整数元不带小数，非整数保留两位', () => {
    expect(fmtYuan(1200)).toBe('12');
    expect(fmtYuan(1250)).toBe('12.50');
  });
});

describe('pct', () => {
  it('空值 / 非数字返回「—」', () => {
    expect(pct(null)).toBe('—');
    expect(pct(undefined)).toBe('—');
    expect(pct(Number.NaN)).toBe('—');
  });

  it('按位数补百分比', () => {
    expect(pct(50)).toBe('50%');
    expect(pct(0.5, 1)).toBe('0.5%');
  });
});

describe('fmtDuration', () => {
  it('空值 / 0 / 负数返回「—」', () => {
    expect(fmtDuration(null)).toBe('—');
    expect(fmtDuration(0)).toBe('—');
    expect(fmtDuration(-2)).toBe('—');
  });

  it('不足 1 小时按分钟', () => {
    expect(fmtDuration(0.5)).toBe('30 分钟');
  });

  it('小时与分钟组合', () => {
    expect(fmtDuration(3.3333)).toBe('3 小时 20 分');
    expect(fmtDuration(2)).toBe('2 小时');
  });

  it('超过 24 小时换算为天', () => {
    expect(fmtDuration(26)).toBe('1 天 2 小时');
  });
});

describe('countdownText', () => {
  it('空值 / 已过期返回 null', () => {
    expect(countdownText(null)).toBeNull();
    expect(countdownText('')).toBeNull();
    expect(countdownText('2020-01-01T00:00:00.000Z')).toBeNull();
  });

  it('未来时间返回倒计时文案', () => {
    const future = new Date(Date.now() + 3600_000).toISOString();
    expect(countdownText(future)).toMatch(/小时|分|秒/);
  });
});

describe('initials', () => {
  it('空名返回「匿」', () => {
    expect(initials('')).toBe('匿');
    expect(initials('   ')).toBe('匿');
    expect(initials(null)).toBe('匿');
  });

  it('中文取末字，英文取首字母大写', () => {
    expect(initials('翁成航')).toBe('航');
    expect(initials('alice')).toBe('A');
  });
});

describe('avatarColor', () => {
  it('d1–d8 固定映射到对应槽位', () => {
    expect(avatarColor('d1')).toBe(AVATAR_COLORS[0]);
    expect(avatarColor('d8')).toBe(AVATAR_COLORS[7]);
  });

  it('同一种子稳定取色，空种子回落 d1', () => {
    expect(avatarColor('alice')).toBe(avatarColor('alice'));
    expect(avatarColor('')).toBe(avatarColor('d1'));
  });
});

describe('boolText', () => {
  it('真值返回「是」，其余返回「否」', () => {
    expect(boolText(true)).toBe('是');
    expect(boolText(1)).toBe('是');
    expect(boolText('x')).toBe('是');
    expect(boolText(false)).toBe('否');
    expect(boolText(0)).toBe('否');
    expect(boolText(null)).toBe('否');
  });
});

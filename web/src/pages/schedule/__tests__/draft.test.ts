import { describe, expect, it } from 'vitest';
import {
  AVAIL_META,
  buildPayload,
  draftFromPayload,
  emptyDraft,
  nextAvail,
  slotLabel,
  validateDraft
} from '../draft';
import type { SchedDraft, SchedPayload } from '../types';

const sample: SchedDraft = {
  members: [
    { id: 'm1', name: '阿航', min: 1, max: 3 },
    { id: 'm2', name: '小妙', min: 1, max: 3 }
  ],
  slots: [
    { id: 's1', date: '2026-03-09', need: 1, skills: [] },
    { id: 's2', date: '2026-03-10', need: 1, skills: ['开车'] }
  ],
  availability: { m1: { s1: 'ok' }, m2: { s1: 'prefer' } },
  rules: { maxConsecutiveDays: 2, balanceTolerance: 1 }
};

describe('emptyDraft 默认值', () => {
  it('成员 / 时段 / 可用性为空，规则取默认', () => {
    expect(emptyDraft()).toEqual({
      members: [],
      slots: [],
      availability: {},
      rules: { maxConsecutiveDays: 2, balanceTolerance: 1 }
    });
  });
});

describe('buildPayload', () => {
  it('slot 标签由日期派生，成员与规则透传', () => {
    const payload = buildPayload(sample);
    expect(payload.slots[0].label).toBe(slotLabel('2026-03-09'));
    expect(payload.slots[1].skills).toEqual(['开车']);
    expect(payload.members).toHaveLength(2);
    expect(payload.rules).toEqual({ maxConsecutiveDays: 2, balanceTolerance: 1 });
    expect(payload.availability).toEqual(sample.availability);
  });
});

describe('draftFromPayload 回填与回落', () => {
  it('缺字段回落为空结构与默认规则', () => {
    const draft = draftFromPayload({
      members: [],
      slots: [],
      availability: {}
    } as unknown as SchedPayload);
    expect(draft.rules).toEqual({ maxConsecutiveDays: 2, balanceTolerance: 1 });
    expect(draft.members).toEqual([]);
  });

  it('成员 min / max 缺省回落，skills 克隆不共享引用', () => {
    const draft = draftFromPayload({
      members: [{ id: 'm1', name: '阿航' }],
      slots: [{ id: 's1', date: '2026-03-09', need: 1, skills: ['开车'] }],
      availability: {}
    } as unknown as SchedPayload);
    expect(draft.members[0].min).toBe(0);
    expect(draft.members[0].max).toBe(3);
    draft.slots[0].skills.push('做饭');
    const again = draftFromPayload({
      members: [],
      slots: [{ id: 's1', date: '2026-03-09', need: 1, skills: ['开车'] }],
      availability: {}
    } as unknown as SchedPayload);
    expect(again.slots[0].skills).toEqual(['开车']);
  });

  it('buildPayload → draftFromPayload → buildPayload 往返一致', () => {
    const payload = buildPayload(sample);
    const back = draftFromPayload(payload);
    expect(buildPayload(back)).toEqual(payload);
  });
});

describe('nextAvail 循环切换', () => {
  it('按 可 → 优先 → 避开 → 不可用 → 可 循环', () => {
    expect(nextAvail('ok')).toBe('prefer');
    expect(nextAvail('prefer')).toBe('avoid');
    expect(nextAvail('avoid')).toBe('no');
    expect(nextAvail('no')).toBe('ok');
  });

  it('四种状态均有展示文案', () => {
    expect(AVAIL_META.ok.label).toBe('可');
    expect(AVAIL_META.prefer.label).toBe('优先');
    expect(AVAIL_META.avoid.label).toBe('避开');
    expect(AVAIL_META.no.label).toBe('不可用');
  });
});

describe('slotLabel', () => {
  it('空日期返回「未排期」', () => {
    expect(slotLabel('')).toBe('未排期');
  });

  it('非法日期原样返回', () => {
    expect(slotLabel('not-a-date')).toBe('not-a-date');
  });

  it('合法日期输出「月/日 周几」', () => {
    expect(slotLabel('2026-03-09')).toMatch(/3\/9 周/);
  });
});

describe('validateDraft', () => {
  it('无成员提示', () => {
    expect(validateDraft({ ...sample, members: [] })).toBe('请添加成员');
  });

  it('无时段提示', () => {
    expect(validateDraft({ ...sample, slots: [] })).toBe('请添加时间段');
  });

  it('最少班次多于最多班次提示', () => {
    expect(validateDraft({ ...sample, members: [{ id: 'm1', name: 'x', min: 3, max: 1 }] })).toBe(
      '存在成员的最少班次多于最多班次，请调整'
    );
  });

  it('合法草稿返回 null', () => {
    expect(validateDraft(sample)).toBeNull();
  });
});

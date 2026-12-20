import { describe, expect, it } from 'vitest';
import { defaultDraft, MAX_OPTIONS, type Draft } from '../draft';
import { validateDraft } from '../validation';

function draft(overrides: Partial<Draft> = {}): Draft {
  return { ...defaultDraft(), ...overrides };
}

function options(labels: string[]) {
  return labels.map((label, i) => ({ id: `o${i + 1}`, label, note: '' }));
}

describe('步骤 1：选项校验', () => {
  it('单选选项不足 2 个提示下限', () => {
    const d = draft({ method: 'single_choice', options: options(['只有一项']) });
    expect(validateDraft(d, 1).options).toBe('至少需要 2 个选项');
  });

  it('排序投票至少需要 3 个选项', () => {
    const d = draft({ method: 'ranking', options: options(['甲', '乙']) });
    expect(validateDraft(d, 1).options).toBe('排序投票至少需要 3 个选项');
  });

  it('选项名为空提示「选项名称未填写」', () => {
    const d = draft({ options: options(['', '乙']) });
    expect(validateDraft(d, 1).options).toBe('选项名称未填写');
  });

  it('选项名重复提示「选项名称重复」', () => {
    const d = draft({ options: options(['同名', '同名']) });
    expect(validateDraft(d, 1).options).toBe('选项名称重复');
  });

  it('超过上限提示最多选项数', () => {
    const d = draft({ options: options(Array.from({ length: MAX_OPTIONS + 1 }, (_, i) => `项${i}`)) });
    expect(validateDraft(d, 1).options).toBe(`最多 ${MAX_OPTIONS} 个选项`);
  });

  it('合法选项组合不报错', () => {
    const d = draft({ options: options(['甲', '乙']) });
    expect(validateDraft(d, 1).options).toBeUndefined();
  });
});

describe('步骤 2：设置校验', () => {
  it('标题过短 / 过长分别提示', () => {
    expect(validateDraft(draft({ title: 'A' }), 2).title).toBe('标题至少 2 个字');
    expect(validateDraft(draft({ title: 'A'.repeat(81) }), 2).title).toBe('标题最多 80 个字');
  });

  it('自定义截止时间未选择提示', () => {
    const d = draft({ deadlineMode: 'custom', deadlineCustom: '' });
    expect(validateDraft(d, 2).deadline).toBe('请选择截止时间，或设置为不设截止');
  });

  it('截止时间早于现在提示', () => {
    const d = draft({
      deadlineMode: 'custom',
      deadlineCustom: new Date(Date.now() - 3600_000).toISOString()
    });
    expect(validateDraft(d, 2).deadline).toBe('截止时间不能早于现在');
  });

  it('法定人数超出 0–100 提示', () => {
    expect(validateDraft(draft({ quorumPct: -1 }), 2).quorum).toBe('法定人数需在 0–100% 之间');
    expect(validateDraft(draft({ quorumPct: 101 }), 2).quorum).toBe('法定人数需在 0–100% 之间');
    expect(validateDraft(draft({ quorumPct: Number.NaN }), 2).quorum).toBe('法定人数需在 0–100% 之间');
  });

  it('预算投票点数非法提示区间', () => {
    const d = draft({ method: 'budget', maxPoints: 0 });
    expect(validateDraft(d, 2).maxPoints).toBe('预算点数需在 1–10000 之间');
  });

  it('合法设置不报错', () => {
    const d = draft({ title: '部门聚餐去哪', deadlineMode: 'none', quorumPct: 50 });
    const errs = validateDraft(d, 2);
    expect(errs.title).toBeUndefined();
    expect(errs.deadline).toBeUndefined();
    expect(errs.quorum).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { METHOD_LIST, METHOD_META } from '../meta';

describe('METHOD_META 标签', () => {
  it('六种方法全部有元数据', () => {
    expect(METHOD_LIST).toHaveLength(6);
    for (const m of METHOD_LIST) {
      expect(METHOD_META[m].label).toBeTruthy();
      expect(METHOD_META[m].icon).toBeTruthy();
      expect(METHOD_META[m].when).toBeTruthy();
    }
  });

  it('yes_no 标签为「表决」，budget 标签为「预算投票」', () => {
    expect(METHOD_META.yes_no.label).toBe('表决');
    expect(METHOD_META.budget.label).toBe('预算投票');
  });

  it('单选 / 批准 / 排序 / 评分标签与通俗命名一致', () => {
    expect(METHOD_META.single_choice.label).toBe('单选');
    expect(METHOD_META.approval.label).toBe('批准投票');
    expect(METHOD_META.ranking.label).toBe('排序投票');
    expect(METHOD_META.score.label).toBe('评分');
  });
});

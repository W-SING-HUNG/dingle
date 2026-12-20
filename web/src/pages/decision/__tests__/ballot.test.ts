import { describe, expect, it } from 'vitest';
import {
  buildPayload,
  echoChoice,
  initDraft,
  METHOD_KIND,
  moveItem,
  patchDraft,
  pickDraft,
  toggleSet,
  validateDraft,
  type BallotDraft
} from '../ballot';
import type { DecisionDTO, Method } from '../types';
import { makeDecision, makeOptions } from '../../../test/fixtures';

function decide(method: Method, extra: Partial<DecisionDTO> = {}): DecisionDTO {
  return makeDecision({ method, options: makeOptions(), ...extra });
}

describe('initDraft 空态回填', () => {
  it('single 未投票时 selected 为 null', () => {
    expect(initDraft(decide('single_choice'))).toEqual({ kind: 'single', selected: null });
  });

  it('approval 未投票时为空集合', () => {
    const d = initDraft(decide('approval'));
    expect(d.kind).toBe('approval');
    if (d.kind === 'approval') expect(d.selected.size).toBe(0);
  });

  it('ranking 未投票时默认按选项顺序排满', () => {
    const d = initDraft(decide('ranking'));
    expect(d.kind).toBe('ranking');
    if (d.kind === 'ranking') expect(d.ranked).toEqual(['o1', 'o2']);
  });

  it('score / budget 未投票时为空记录', () => {
    expect(initDraft(decide('score'))).toEqual({ kind: 'score', scores: {} });
    expect(initDraft(decide('budget'))).toEqual({ kind: 'budget', allocations: {} });
  });

  it('yes_no 未投票时 choice 为 null', () => {
    expect(initDraft(decide('yes_no'))).toEqual({ kind: 'yes_no', choice: null });
  });
});

describe('initDraft 已存选票回填', () => {
  it('single 回填 optionId', () => {
    const d = decide('single_choice', {
      myBallot: { participantId: 'p1', payload: { optionId: 'o2' }, revision: 1, updatedAt: '' }
    });
    expect(initDraft(d)).toEqual({ kind: 'single', selected: 'o2' });
  });

  it('approval 回填 optionIds 集合', () => {
    const d = decide('approval', {
      myBallot: { participantId: 'p1', payload: { optionIds: ['o1'] }, revision: 1, updatedAt: '' }
    });
    const draft = initDraft(d);
    expect(draft.kind).toBe('approval');
    if (draft.kind === 'approval') expect([...draft.selected]).toEqual(['o1']);
  });

  it('ranking 回填 ranked 顺序', () => {
    const d = decide('ranking', {
      myBallot: { participantId: 'p1', payload: { ranked: ['o2', 'o1'] }, revision: 1, updatedAt: '' }
    });
    expect(initDraft(d)).toEqual({ kind: 'ranking', ranked: ['o2', 'o1'] });
  });

  it('score / budget 回填数值记录', () => {
    const score = decide('score', {
      myBallot: { participantId: 'p1', payload: { scores: { o1: 80 } }, revision: 1, updatedAt: '' }
    });
    expect(initDraft(score)).toEqual({ kind: 'score', scores: { o1: 80 } });
    const budget = decide('budget', {
      myBallot: { participantId: 'p1', payload: { allocations: { o1: 30 } }, revision: 1, updatedAt: '' }
    });
    expect(initDraft(budget)).toEqual({ kind: 'budget', allocations: { o1: 30 } });
  });

  it('yes_no 回填 choice', () => {
    const d = decide('yes_no', {
      myBallot: { participantId: 'p1', payload: { choice: 'no' }, revision: 1, updatedAt: '' }
    });
    expect(initDraft(d)).toEqual({ kind: 'yes_no', choice: 'no' });
  });
});

describe('patchDraft', () => {
  it('补丁缺省字段沿用草稿原值', () => {
    const draft: BallotDraft = { kind: 'single', selected: 'o1' };
    expect(patchDraft(draft, {})).toEqual({ kind: 'single', selected: 'o1' });
  });

  it('补丁提供字段时整体替换', () => {
    const draft: BallotDraft = { kind: 'approval', selected: new Set(['o1']) };
    const next = patchDraft(draft, { selected: new Set(['o2']) }) as Extract<
      BallotDraft,
      { kind: 'approval' }
    >;
    expect([...next.selected]).toEqual(['o2']);
  });

  it('budget 补丁替换 allocations', () => {
    const draft: BallotDraft = { kind: 'budget', allocations: { o1: 10 } };
    expect(patchDraft(draft, { allocations: { o2: 5 } })).toEqual({
      kind: 'budget',
      allocations: { o2: 5 }
    });
  });
});

describe('pickDraft', () => {
  it('分支一致时返回收窄后的草稿', () => {
    const draft: BallotDraft = { kind: 'yes_no', choice: 'abstain' };
    expect(pickDraft(draft, 'yes_no').choice).toBe('abstain');
  });

  it('分支不一致时抛中文错误', () => {
    const draft: BallotDraft = { kind: 'single', selected: 'o1' };
    expect(() => pickDraft(draft, 'approval')).toThrow('选票草稿类型与投票方式不一致');
  });
});

describe('validateDraft 边界文案', () => {
  it('single 未选择提示选择', () => {
    expect(validateDraft(decide('single_choice'), { kind: 'single', selected: null })).toBe('请选择一个选项');
  });

  it('approval 空集合提示至少一个', () => {
    expect(validateDraft(decide('approval'), { kind: 'approval', selected: new Set() })).toBe(
      '至少选择 1 个可接受的选项'
    );
  });

  it('ranking 空排序提示不能为空', () => {
    expect(validateDraft(decide('ranking'), { kind: 'ranking', ranked: [] })).toBe('排序结果不能为空');
  });

  it('score 全空提示打分', () => {
    expect(validateDraft(decide('score'), { kind: 'score', scores: {} })).toBe('请为至少一个选项打分');
  });

  it('budget 超出上限提示超分配', () => {
    const d = decide('budget');
    expect(validateDraft(d, { kind: 'budget', allocations: { o1: 120 } })).toBe(
      '分配点数超出上限，请减少分配点数。'
    );
  });

  it('yes_no 未表态提示选择态度', () => {
    expect(validateDraft(decide('yes_no'), { kind: 'yes_no', choice: null })).toBe('请选择表决态度');
  });
});

describe('buildPayload 往返与清洗', () => {
  it('single 输出 optionId', () => {
    expect(buildPayload(decide('single_choice'), { kind: 'single', selected: 'o1' })).toEqual({
      optionId: 'o1'
    });
  });

  it('approval 输出 optionIds 数组', () => {
    expect(buildPayload(decide('approval'), { kind: 'approval', selected: new Set(['o2', 'o1']) })).toEqual({
      optionIds: ['o2', 'o1']
    });
  });

  it('ranking 输出 ranked 数组', () => {
    expect(buildPayload(decide('ranking'), { kind: 'ranking', ranked: ['o2', 'o1'] })).toEqual({
      ranked: ['o2', 'o1']
    });
  });

  it('score 丢弃越界与非整数分值', () => {
    const payload = buildPayload(decide('score'), {
      kind: 'score',
      scores: { o1: 80, o2: 120, o3: -3, o4: 55.5 }
    });
    expect(payload).toEqual({ scores: { o1: 80 } });
  });

  it('budget 仅保留正数分配', () => {
    const payload = buildPayload(decide('budget'), {
      kind: 'budget',
      allocations: { o1: 10, o2: 0, o3: -5 }
    });
    expect(payload).toEqual({ allocations: { o1: 10 } });
  });

  it('yes_no 输出 choice', () => {
    expect(buildPayload(decide('yes_no'), { kind: 'yes_no', choice: 'yes' })).toEqual({
      choice: 'yes'
    });
  });
});

describe('echoChoice 回显', () => {
  it('approval 用顿号连接选项名', () => {
    const d = decide('approval');
    expect(echoChoice(d, { optionIds: ['o1', 'o2'] })).toBe('甲选项、乙选项');
  });

  it('ranking 用大于号连接排序', () => {
    const d = decide('ranking');
    expect(echoChoice(d, { ranked: ['o2', 'o1'] })).toBe('乙选项 > 甲选项');
  });

  it('yes_no 映射赞成 / 反对 / 弃权', () => {
    const d = decide('yes_no');
    expect(echoChoice(d, { choice: 'yes' })).toBe('赞成');
    expect(echoChoice(d, { choice: 'no' })).toBe('反对');
    expect(echoChoice(d, { choice: 'abstain' })).toBe('弃权');
  });

  it('空选票回显「—」', () => {
    expect(echoChoice(decide('single_choice'), {})).toBe('—');
  });
});

describe('集合与数组小工具', () => {
  it('toggleSet 加入 / 移除', () => {
    const next = toggleSet(new Set(['o1']), 'o2');
    expect([...next]).toEqual(['o1', 'o2']);
    expect([...toggleSet(next, 'o1')]).toEqual(['o2']);
  });

  it('moveItem 换位不改原数组', () => {
    const arr = ['a', 'b', 'c'];
    expect(moveItem(arr, 0, 2)).toEqual(['b', 'c', 'a']);
    expect(arr).toEqual(['a', 'b', 'c']);
  });

  it('METHOD_KIND 与六种方法一一对应', () => {
    expect(METHOD_KIND.single_choice).toBe('single');
    expect(METHOD_KIND.approval).toBe('approval');
    expect(METHOD_KIND.ranking).toBe('ranking');
    expect(METHOD_KIND.score).toBe('score');
    expect(METHOD_KIND.budget).toBe('budget');
    expect(METHOD_KIND.yes_no).toBe('yes_no');
  });
});

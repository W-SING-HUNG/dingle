import { describe, expect, it } from 'vitest';
import { parseEvidence } from '../parse';

const VALID = {
  decisionId: 'd1',
  method: 'single_choice',
  options: [
    { id: 'o1', label: '甲选项' },
    { id: 'o2', label: '乙选项' }
  ],
  ballots: [{ participantId: 'p1', payload: { optionId: 'o1' }, weight: 1 }]
};

/** 错误文案不得泄露内部英文字段名。 */
const INTERNAL_KEYS = ['decisionId', 'method', 'options', 'ballots', 'participantId', 'payload', 'weight'];

function expectPublicError(err: unknown, message: string) {
  expect(err).toBeInstanceOf(Error);
  expect((err as Error).message).toBe(message);
  for (const key of INTERNAL_KEYS) {
    expect((err as Error).message).not.toContain(key);
  }
}

describe('parseEvidence 合法凭据', () => {
  it('解析顶层凭据并保留强类型字段', () => {
    const ev = parseEvidence(JSON.stringify(VALID));
    expect(ev.decisionId).toBe('d1');
    expect(ev.method).toBe('single_choice');
    expect(ev.options).toHaveLength(2);
    expect(ev.ballots).toHaveLength(1);
    expect(ev.ballots[0].weight).toBe(1);
  });

  it('兼容 { evidence: {...} } 包裹形态', () => {
    const ev = parseEvidence(JSON.stringify({ evidence: VALID }));
    expect(ev.decisionId).toBe('d1');
  });

  it('缺省 weight 回落为 1，可选字段原样保留', () => {
    const ev = parseEvidence(
      JSON.stringify({ ...VALID, title: '聚餐', hash: 'abc', generatedAt: '2026-01-01' })
    );
    expect(ev.title).toBe('聚餐');
    expect(ev.hash).toBe('abc');
    expect(ev.generatedAt).toBe('2026-01-01');
  });
});

describe('parseEvidence 非法凭据抛中文错误', () => {
  it('JSON 无法解析', () => {
    try {
      parseEvidence('{oops');
      expect.unreachable();
    } catch (err) {
      expectPublicError(err, 'JSON 格式无法解析，请检查粘贴内容是否完整');
    }
  });

  it('缺少决策编号', () => {
    const { decisionId: _d, ...rest } = VALID;
    try {
      parseEvidence(JSON.stringify(rest));
      expect.unreachable();
    } catch (err) {
      expectPublicError(err, '凭据缺少决策编号');
    }
  });

  it('缺少投票方式', () => {
    const { method: _m, ...rest } = VALID;
    try {
      parseEvidence(JSON.stringify(rest));
      expect.unreachable();
    } catch (err) {
      expectPublicError(err, '凭据缺少投票方式');
    }
  });

  it('投票方式取值不合法', () => {
    try {
      parseEvidence(JSON.stringify({ ...VALID, method: 'irregular' }));
      expect.unreachable();
    } catch (err) {
      expectPublicError(err, '凭据缺少投票方式');
    }
  });

  it('选项列表不是数组', () => {
    try {
      parseEvidence(JSON.stringify({ ...VALID, options: 'o1' }));
      expect.unreachable();
    } catch (err) {
      expectPublicError(err, '凭据缺少选项列表');
    }
  });

  it('选项元素缺 id 或 label', () => {
    try {
      parseEvidence(JSON.stringify({ ...VALID, options: [{ id: 'o1' }] }));
      expect.unreachable();
    } catch (err) {
      expectPublicError(err, '凭据选项列表格式不正确');
    }
  });

  it('选票列表不是数组', () => {
    try {
      parseEvidence(JSON.stringify({ ...VALID, ballots: {} }));
      expect.unreachable();
    } catch (err) {
      expectPublicError(err, '凭据缺少选票列表');
    }
  });

  it('选票元素缺参与人或 payload', () => {
    try {
      parseEvidence(JSON.stringify({ ...VALID, ballots: [{ payload: {} }] }));
      expect.unreachable();
    } catch (err) {
      expectPublicError(err, '凭据选票列表格式不正确');
    }
  });

  it('顶层结构不是对象', () => {
    try {
      parseEvidence(JSON.stringify([1, 2, 3]));
      expect.unreachable();
    } catch (err) {
      expectPublicError(err, '凭据结构无效，缺少决策编号等必要字段');
    }
  });
});

import { describe, expect, it } from 'vitest';
import {
  buildPayload,
  centsOf,
  draftFromPayload,
  emptyDraft,
  KIND_LABEL,
  validateDraft,
  yuanOfCents
} from '../draft';
import type { Draft } from '../types';

describe('金额换算', () => {
  it('centsOf 元字符串转分，非法 / 非正返回 0', () => {
    expect(centsOf('12.00')).toBe(1200);
    expect(centsOf('0.1')).toBe(10);
    expect(centsOf('')).toBe(0);
    expect(centsOf(-5)).toBe(0);
    expect(centsOf(Number.NaN)).toBe(0);
  });

  it('yuanOfCents 分转两位小数字符串，非法 / 非正返回 0.00', () => {
    expect(yuanOfCents(1205)).toBe('12.05');
    expect(yuanOfCents(0)).toBe('0.00');
    expect(yuanOfCents(-1)).toBe('0.00');
    expect(yuanOfCents('x')).toBe('0.00');
  });
});

describe('KIND_LABEL', () => {
  it('四种分配方式展示名齐全', () => {
    expect(KIND_LABEL.bill).toBe('AA 分账');
    expect(KIND_LABEL.share).toBe('权重分摊');
    expect(KIND_LABEL.assign).toBe('物品分配');
    expect(KIND_LABEL.rent).toBe('房租分摊');
  });
});

describe('buildPayload', () => {
  it('bill：金额转分，空名称回落「未命名支出」', () => {
    const d: Draft = emptyDraft();
    d.bill.members = [{ id: 'm1', name: '阿航' }];
    d.bill.expenses = [{ id: 'e1', label: '', payer: 'm1', amountYuan: '12.00', participants: ['m1'] }];
    const p = buildPayload('bill', d);
    expect(p).toEqual({
      currency: 'CNY',
      members: [{ id: 'm1', name: '阿航' }],
      expenses: [{ id: 'e1', label: '未命名支出', payer: 'm1', amountCents: 1200, participants: ['m1'] }]
    });
  });

  it('share：总额转分，单位空回落，权重非正回落 1', () => {
    const d: Draft = emptyDraft();
    d.share.totalYuan = '1000.00';
    d.share.unit = '';
    d.share.members = [{ id: 'm1', name: '阿航', weight: '0' }];
    const p = buildPayload('share', d);
    expect(p).toEqual({
      totalCents: 100000,
      unit: '费用',
      members: [{ id: 'm1', name: '阿航', weight: 1 }]
    });
  });

  it('assign：物品 / 成员 / 偏好透传', () => {
    const d: Draft = emptyDraft();
    d.assign.items = [{ id: 'i1', label: '座位 1' }];
    d.assign.members = [{ id: 'm1', name: '阿航' }];
    d.assign.preferences = { m1: ['i1'] };
    expect(buildPayload('assign', d)).toEqual({
      items: [{ id: 'i1', label: '座位 1' }],
      members: [{ id: 'm1', name: '阿航' }],
      preferences: { m1: ['i1'] }
    });
  });

  it('rent：房租转分，空名称回落', () => {
    const d: Draft = emptyDraft();
    d.rent.rooms = [{ id: 'r1', label: '', valueYuan: '3000.00', occupantId: 'm1' }];
    d.rent.members = [{ id: 'm1', name: '阿航' }];
    expect(buildPayload('rent', d)).toEqual({
      rooms: [{ id: 'r1', label: '未命名房间', valueCents: 300000, occupantId: 'm1' }],
      members: [{ id: 'm1', name: '阿航' }]
    });
  });
});

describe('draftFromPayload 回填', () => {
  it('null 载荷回落为空草稿', () => {
    expect(draftFromPayload('bill', null)).toEqual(emptyDraft());
    expect(draftFromPayload('share', undefined)).toEqual(emptyDraft());
  });

  it('bill 回填时分还原为元字符串，参与人克隆', () => {
    const d = draftFromPayload('bill', {
      members: [{ id: 'm1', name: '阿航' }],
      expenses: [{ id: 'e1', label: '火锅', payer: 'm1', amountCents: 18000, participants: ['m1'] }]
    });
    expect(d.bill.expenses[0].amountYuan).toBe('180.00');
    d.bill.expenses[0].participants.push('m2');
    const again = draftFromPayload('bill', {
      members: [],
      expenses: [{ id: 'e1', label: '火锅', payer: 'm1', amountCents: 18000, participants: ['m1'] }]
    });
    expect(again.bill.expenses[0].participants).toEqual(['m1']);
  });

  it('share 回填总额元字符串与权重文本', () => {
    const d = draftFromPayload('share', {
      totalCents: 100000,
      unit: '月租',
      members: [{ id: 'm1', name: '阿航', weight: 1.5 }]
    });
    expect(d.share.totalYuan).toBe('1000.00');
    expect(d.share.unit).toBe('月租');
    expect(d.share.members[0].weight).toBe('1.5');
  });
});

describe('validateDraft', () => {
  it('bill 无成员 / 无支出 / 金额非正 / 付款人不在列 / 无参与人分别提示', () => {
    const d: Draft = emptyDraft();
    expect(validateDraft('bill', d)).toBe('请添加参与成员');
    d.bill.members = [{ id: 'm1', name: '阿航' }];
    expect(validateDraft('bill', d)).toBe('请至少添加一条支出记录');
    d.bill.expenses = [{ id: 'e1', label: '奶茶', payer: 'm1', amountYuan: '0', participants: ['m1'] }];
    expect(validateDraft('bill', d)).toBe('支出「奶茶」的金额须大于 0');
    d.bill.expenses[0].amountYuan = '10';
    d.bill.expenses[0].payer = 'mX';
    expect(validateDraft('bill', d)).toBe('支出「奶茶」的付款人不在成员列表中');
    d.bill.expenses[0].payer = 'm1';
    d.bill.expenses[0].participants = [];
    expect(validateDraft('bill', d)).toBe('支出「奶茶」尚未选择参与人');
  });

  it('share 无成员 / 总额非正 / 权重全 0 提示', () => {
    const d: Draft = emptyDraft();
    expect(validateDraft('share', d)).toBe('请添加参与成员');
    d.share.members = [{ id: 'm1', name: '阿航', weight: '1' }];
    expect(validateDraft('share', d)).toBe('总额须大于 0');
    d.share.totalYuan = '100';
    d.share.members[0].weight = '0';
    expect(validateDraft('share', d)).toBe('权重不能全部为 0');
  });

  it('assign 无成员 / 无物品提示', () => {
    const d: Draft = emptyDraft();
    expect(validateDraft('assign', d)).toBe('请添加参与成员');
    d.assign.members = [{ id: 'm1', name: '阿航' }];
    expect(validateDraft('assign', d)).toBe('请至少添加一件待分配物品');
  });

  it('rent 无房间 / 无成员 / 房租总额非正提示', () => {
    const d: Draft = emptyDraft();
    expect(validateDraft('rent', d)).toBe('请添加房间');
    d.rent.rooms = [{ id: 'r1', label: '主卧', valueYuan: '0', occupantId: 'm1' }];
    expect(validateDraft('rent', d)).toBe('请添加居住成员');
    d.rent.members = [{ id: 'm1', name: '阿航' }];
    expect(validateDraft('rent', d)).toBe('房租总额须大于 0');
  });
});

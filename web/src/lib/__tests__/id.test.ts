import { describe, expect, it } from 'vitest';
import { tempId } from '../id';

describe('tempId', () => {
  it('默认带 tmp-row- 前缀', () => {
    expect(tempId()).toMatch(/^tmp-row-/);
  });

  it('自定义前缀进入 id', () => {
    expect(tempId('member')).toMatch(/^tmp-member-/);
  });

  it('连续生成自增且互不相同', () => {
    const a = tempId('x');
    const b = tempId('x');
    const c = tempId('x');
    expect(a).not.toBe(b);
    expect(b).not.toBe(c);
    expect(a).not.toBe(c);
  });

  it('格式为前缀加 base36 序号，不含时间戳或随机段', () => {
    const id = tempId('opt');
    expect(id).toMatch(/^tmp-opt-[0-9a-z]+$/);
  });
});

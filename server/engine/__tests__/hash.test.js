import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stableStringify, contentHash } from '../hash.js';

test('对象键顺序不同，序列化结果一致', () => {
  assert.equal(stableStringify({ a: 1, b: 2 }), stableStringify({ b: 2, a: 1 }));
});

test('嵌套对象的键也会递归排序', () => {
  assert.equal(
    stableStringify({ z: { y: 1, x: 2 }, a: [3, 4] }),
    stableStringify({ a: [3, 4], z: { x: 2, y: 1 } })
  );
});

test('数组保持原顺序', () => {
  assert.notEqual(stableStringify([1, 2, 3]), stableStringify([3, 2, 1]));
  assert.equal(stableStringify([1, 2, 3]), stableStringify([1, 2, 3]));
});

test('数字规范化：-0 归 0', () => {
  assert.equal(stableStringify(-0), stableStringify(0));
  assert.equal(stableStringify(1.5), '1.5');
});

test('contentHash 返回 sha256 前缀，同输入同哈希', () => {
  const h1 = contentHash({ x: [1, 2], y: '你好' });
  const h2 = contentHash({ y: '你好', x: [1, 2] });
  assert.match(h1, /^sha256:[0-9a-f]{64}$/);
  assert.equal(h1, h2);
});

test('不同内容哈希不同', () => {
  assert.notEqual(contentHash('a'), contentHash('b'));
});

test('undefined 序列化为 null，稳定可复现', () => {
  assert.equal(stableStringify(undefined), 'null');
  assert.equal(contentHash(undefined), contentHash(null));
});

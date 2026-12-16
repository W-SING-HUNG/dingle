// 确定性序列化与内容哈希：对象键排序、数组保序、数字规范化。
// 纯函数、零依赖、无 IO。
import { createHash } from 'node:crypto';

/**
 * 规范化数字：-0 归 0，整数原样输出，其余用最短字符串表示。
 * @param {number} v
 * @returns {string}
 */
function normalizeNumber(v) {
  if (Number.isNaN(v)) return 'null';
  if (!Number.isFinite(v)) return 'null';
  return Object.is(v, -0) ? '0' : String(v);
}

/**
 * 确定性序列化：相同结构永远得到相同字符串。
 * - 对象键按字典序递归排序；
 * - 数组保持原顺序；
 * - undefined 视为 null。
 * @param {unknown} value
 * @returns {string}
 */
export function stableStringify(value) {
  if (value === null || value === undefined) return 'null';
  const t = typeof value;
  if (t === 'boolean') return value ? 'true' : 'false';
  if (t === 'number') return normalizeNumber(value);
  if (t === 'string') return JSON.stringify(value);
  if (t === 'bigint') return `${value}n`;
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  if (t === 'object') {
    const keys = Object.keys(value).sort();
    const parts = keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`);
    return `{${parts.join(',')}}`;
  }
  return JSON.stringify(String(value));
}

/**
 * 对任意可序列化内容计算 SHA-256 内容哈希。
 * @param {unknown} value
 * @returns {string} 形如 "sha256:ab12…"
 */
export function contentHash(value) {
  const hex = createHash('sha256').update(stableStringify(value), 'utf8').digest('hex');
  return `sha256:${hex}`;
}

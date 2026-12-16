/**
 * 临时行 id 生成器。
 *
 * 编辑态里的成员 / 支出 / 班次行在保存前还没有服务端 id，需要一个稳定的
 * React key。这里刻意不用 `Date.now()` 或 `Math.random()`：渲染期取时间属于
 * 副作用，会让同一份数据在两次渲染间拿到不同 key。改成模块级自增序号，
 * 前缀统一带 `tmp-`，与后端的 UUID 不可能撞号。
 */
let seq = 0;

export function tempId(prefix = 'row'): string {
  seq += 1;
  return `tmp-${prefix}-${seq.toString(36)}`;
}

/**
 * 编辑态临时行 id 生成器。
 *
 * 保存前的成员 / 支出 / 班次行没有服务端 id，需要一个稳定的 React key。
 * 序号在模块级自增，前缀统一带 `tmp-`，与后端 UUID 不冲突。
 */
let seq = 0;

/** 生成带 `tmp-` 前缀的临时序号 id；prefix 用于区分行类型 */
export function tempId(prefix = 'row'): string {
  seq += 1;
  return `tmp-${prefix}-${seq.toString(36)}`;
}

/**
 * 凭据解析：JSON 语法与必要字段校验，错误信息面向用户、可定位原因。
 */
import type { Evidence } from '../types';

export const MAX_EVIDENCE_BYTES = 256 * 1024;
export const MAX_EVIDENCE_LABEL = '256 KB';

export function parseEvidence(raw: string): Evidence {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    throw new Error('JSON 格式无法解析，请检查粘贴内容是否完整');
  }
  const ev =
    obj && typeof obj === 'object' && 'evidence' in obj ? (obj as { evidence: unknown }).evidence : obj;
  if (!ev || typeof ev !== 'object') {
    throw new Error('凭据结构无效，缺少 decisionId 等必要字段');
  }
  const e = ev as Partial<Evidence>;
  if (!e.decisionId) throw new Error('凭据缺少 decisionId 字段');
  if (!e.method) throw new Error('凭据缺少 method 投票方式字段');
  if (!Array.isArray(e.options)) throw new Error('凭据缺少 options 选项数组');
  if (!Array.isArray(e.ballots)) throw new Error('凭据缺少 ballots 选票数组');
  return e as Evidence;
}

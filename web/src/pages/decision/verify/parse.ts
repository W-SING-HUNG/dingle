/**
 * 复核凭据解析：JSON 语法校验、顶层字段与数组元素形状守卫，返回强类型 Evidence。
 * 错误信息面向用户，不暴露内部字段名。
 */
import type { DecisionOption, Evidence, Method } from '../types';

/** 凭据 JSON 体积上限（256 KB），防止超大文件阻塞主线程。 */
export const MAX_EVIDENCE_BYTES = 256 * 1024;
/** 凭据体积上限的用户可读文案，与 MAX_EVIDENCE_BYTES 保持一致。 */
export const MAX_EVIDENCE_LABEL = '256 KB';

const METHODS: readonly Method[] = ['single_choice', 'approval', 'ranking', 'score', 'budget', 'yes_no'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

/** 守卫选项元素：须为对象，id / label 为非空字符串。 */
function parseOptions(raw: unknown): DecisionOption[] {
  if (!Array.isArray(raw)) throw new Error('凭据缺少选项列表');
  return raw.map((entry) => {
    if (!isRecord(entry)) throw new Error('凭据选项列表格式不正确');
    const id = asString(entry.id);
    const label = asString(entry.label);
    if (!id || !label) throw new Error('凭据选项列表格式不正确');
    const note = asString(entry.note);
    return note ? { id, label, note } : { id, label };
  });
}

/** 守卫选票元素：participantId 为字符串，payload 为对象；权重缺省为 1。 */
function parseBallots(raw: unknown): Evidence['ballots'] {
  if (!Array.isArray(raw)) throw new Error('凭据缺少选票列表');
  return raw.map((entry) => {
    if (!isRecord(entry)) throw new Error('凭据选票列表格式不正确');
    const participantId = asString(entry.participantId);
    if (!participantId || !isRecord(entry.payload)) throw new Error('凭据选票列表格式不正确');
    const weight = typeof entry.weight === 'number' && Number.isFinite(entry.weight) ? entry.weight : 1;
    return { participantId, weight, payload: entry.payload };
  });
}

/**
 * 解析并校验复核凭据。
 * @param raw 粘贴或上传的凭据 JSON 文本。
 * @returns 校验通过的强类型凭据。
 * @throws {Error} 凭据无法解析或形状不符合契约时，抛出面向用户的中文错误。
 */
export function parseEvidence(raw: string): Evidence {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    throw new Error('JSON 格式无法解析，请检查粘贴内容是否完整');
  }
  const ev = isRecord(obj) && 'evidence' in obj ? obj.evidence : obj;
  if (!isRecord(ev)) {
    throw new Error('凭据结构无效，缺少决策编号等必要字段');
  }

  const decisionId = asString(ev.decisionId);
  if (!decisionId) throw new Error('凭据缺少决策编号');
  const method = asString(ev.method);
  if (!method || !METHODS.includes(method as Method)) throw new Error('凭据缺少投票方式');
  const options = parseOptions(ev.options);
  const ballots = parseBallots(ev.ballots);

  const evidence: Evidence = { decisionId, method: method as Method, options, ballots };

  const title = asString(ev.title);
  if (title) evidence.title = title;
  if (isRecord(ev.settings)) evidence.settings = ev.settings as unknown as Evidence['settings'];
  if (ev.result !== undefined) evidence.result = (ev.result as Evidence['result']) ?? null;
  const hash = asString(ev.hash);
  if (hash) evidence.hash = hash;
  const generatedAt = asString(ev.generatedAt);
  if (generatedAt) evidence.generatedAt = generatedAt;

  return evidence;
}

/**
 * 新建决策向导的分步校验。错误按字段返回，由 Field 就地展示并以 role="alert" 播报。
 */
import type { Draft } from './draft';
import { MAX_OPTIONS, MIN_OPTIONS } from './draft';

export type DraftErrors = Record<string, string>;

/** 校验当前步骤；step 从 0 起，1 为选项步，2 为设置步 */
export function validateDraft(draft: Draft, step: number): DraftErrors {
  const errs: DraftErrors = {};

  if (step === 1) {
    const min = MIN_OPTIONS(draft.method);
    if (draft.options.length < min) {
      errs.options = draft.method === 'ranking' ? '排序投票至少需要 3 个选项' : '至少需要 2 个选项';
    } else if (draft.options.length > MAX_OPTIONS) {
      errs.options = `最多 ${MAX_OPTIONS} 个选项`;
    } else {
      const labels = draft.options.map((o) => o.label.trim());
      if (labels.some((l) => !l)) {
        errs.options = '还有选项没填名称';
      } else if (new Set(labels).size !== labels.length) {
        errs.options = '选项名称重复了';
      }
    }
  }

  if (step === 2) {
    const title = draft.title.trim();
    if (title.length < 2) errs.title = '标题至少 2 个字';
    else if (title.length > 80) errs.title = '标题最多 80 个字';

    if (draft.deadlineMode === 'custom') {
      if (!draft.deadlineCustom) {
        errs.deadline = '请选择截止时间，或设置为不设截止';
      } else {
        const t = new Date(draft.deadlineCustom);
        if (Number.isNaN(t.getTime()) || t.getTime() <= Date.now()) {
          errs.deadline = '截止时间不能早于现在';
        }
      }
    }

    if (Number.isNaN(draft.quorumPct) || draft.quorumPct < 0 || draft.quorumPct > 100) {
      errs.quorum = '法定人数需在 0–100% 之间';
    }

    if (draft.method === 'budget') {
      if (!Number.isInteger(draft.maxPoints) || draft.maxPoints < 1 || draft.maxPoints > 10000) {
        errs.maxPoints = '预算点数需在 1–10000 之间';
      }
    }
  }

  return errs;
}

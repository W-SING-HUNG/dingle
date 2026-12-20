/**
 * 决策模板：拉取模板列表，并把模板内容回填到草稿。
 */
import { api } from '../../lib/api';
import type { Anonymity, Method } from '../decision/types';
import type { Draft, EditorOption } from './draft';
import { DEADLINE_HOURS, MAX_OPTIONS, MIN_OPTIONS, emptyOptions } from './draft';

export interface TemplateItem {
  id: string;
  kind: string;
  title: string;
  description?: string;
  method: Method;
  options: string[];
  tags?: string[];
  settingsHint?: { anonymity?: Anonymity; deadlineHours?: number };
}

/**
 * 拉取决策模板列表，仅保留 kind === 'decision' 的条目。
 * @returns {Promise<TemplateItem[]>} 决策模板列表
 */
export async function fetchTemplates(): Promise<TemplateItem[]> {
  const res = await api.get<{ items: TemplateItem[] }>('/api/templates');
  return (res.items || []).filter((t) => t.kind === 'decision');
}

function deadlineModeFor(hours?: number): Draft['deadlineMode'] {
  if (!hours) return 'none';
  const hit = (Object.keys(DEADLINE_HOURS) as Array<keyof typeof DEADLINE_HOURS>).find(
    (k) => DEADLINE_HOURS[k] === hours
  );
  return hit || '3h';
}

/** 用模板回填草稿；与模板无关的设置项回到默认值，避免带出上一份草稿的残留 */
export function applyTemplate(base: Draft, tpl: TemplateItem): Draft {
  const labels = (tpl.options || []).filter(Boolean).slice(0, MAX_OPTIONS);
  const options: EditorOption[] =
    labels.length >= MIN_OPTIONS(tpl.method)
      ? labels.map((label, i) => ({ id: `o${i + 1}`, label, note: '' }))
      : emptyOptions(tpl.method);

  return {
    ...base,
    title: tpl.title,
    description: tpl.description || '',
    method: tpl.method,
    options,
    anonymity: tpl.settingsHint?.anonymity || 'none',
    deadlineMode: deadlineModeFor(tpl.settingsHint?.deadlineHours),
    deadlineCustom: '',
    allowChange: true,
    liveResult: true,
    quorumPct: 0,
    threshold: 'majority',
    guestAllowed: true,
    maxPoints: 100,
    spaceId: base.spaceId
  };
}

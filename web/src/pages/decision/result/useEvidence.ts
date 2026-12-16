/**
 * 凭据导出动作：拉取 evidence 后走统一下载工具落盘 JSON，失败由 useAction 默认 toast 播报。
 */
import { api } from '../../../lib/api';
import { downloadJson } from '../../../lib/download';
import { toast } from '../../../lib/toast';
import { useAction } from '../../../lib/hooks';
import type { Evidence } from '../types';

export function useEvidence(decisionId: string | undefined) {
  return useAction(
    async () => {
      if (!decisionId) return;
      const res = await api.get<{ evidence: Evidence }>(`/api/decisions/${decisionId}/evidence`);
      downloadJson(res.evidence, `dingle-${decisionId}-evidence.json`);
    },
    { onSuccess: () => toast.success('凭据 JSON 已导出') }
  );
}

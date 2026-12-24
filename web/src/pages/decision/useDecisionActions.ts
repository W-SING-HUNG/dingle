/**
 * 决策页动作编排：加入、投票/改票、结束。
 * 全部走 useAction（默认错误 toast + ref 防双击）；投票额外回填内联错误态。
 */
import { useMemo, type Dispatch, type SetStateAction } from 'react';
import { api, errorText } from '../../lib/api';
import { toast } from '../../lib/toast';
import { useAction } from '../../lib/hooks';
import { buildPayload, validateDraft } from './ballot';
import { THRESHOLD_META } from './meta';
import type { useBallotController } from './useBallot';
import type { DecisionDTO, Result } from './types';

export function useDecisionActions(
  decision: DecisionDTO | null,
  setDecision: Dispatch<SetStateAction<DecisionDTO | null>>,
  setResult: Dispatch<SetStateAction<Result | null>>,
  ballot: ReturnType<typeof useBallotController>,
  onClosed?: () => void
) {
  const join = useAction(
    async (name?: string) => {
      const res = await api.post<{
        participant: NonNullable<DecisionDTO['myParticipant']>;
        decision: DecisionDTO;
      }>(`/api/decisions/${decision?.id}/join`, { name });
      setDecision(res.decision);
      if (res.participant) {
        setDecision((d) => (d ? { ...d, myParticipant: res.participant } : d));
      }
    },
    { onSuccess: () => toast.success('已加入，可参与投票') }
  );

  const submit = useAction(
    async () => {
      if (!decision || !ballot.draft) return;
      const validationError = validateDraft(decision, ballot.draft);
      if (validationError) {
        ballot.setVoteError(validationError);
        return;
      }
      const payload = buildPayload(decision, ballot.draft);
      const res = await api.put<{
        ballot: DecisionDTO['myBallot'];
        result: Result | null;
        votedCount: number;
        participantCount: number;
      }>(`/api/decisions/${decision?.id}/ballot`, { payload });
      setDecision(
        (d) =>
          d && {
            ...d,
            myBallot: res.ballot,
            votedCount: res.votedCount,
            participantCount: res.participantCount,
            // 本地同步参与者名单：投票接口只返回计数，避免名单仍显示「未投」直到刷新页面
            participants:
              d.participants?.map((p) => (p.id === d.myParticipant?.id ? { ...p, hasVoted: true } : p)) ??
              d.participants,
            notVotedCount:
              d.notVotedCount != null && !d.myParticipant?.hasVoted
                ? Math.max(0, d.notVotedCount - 1)
                : d.notVotedCount,
            myParticipant: d.myParticipant ? { ...d.myParticipant, hasVoted: true } : d.myParticipant
          }
      );
      if (res.result) setResult(res.result);
      ballot.resetAfterVote();
      toast.success('投票成功');
    },
    {
      onError: (e) => {
        const msg = errorText(e);
        ballot.setVoteError(msg);
        toast.error(msg);
      }
    }
  );

  const doClose = useAction(
    async () => {
      const res = await api.post<{ decision: DecisionDTO; result: Result | null }>(
        `/api/decisions/${decision?.id}/close`,
        {}
      );
      setDecision(res.decision);
      setResult(res.result);
    },
    {
      onSuccess: () => {
        toast.success('已结束并公布结果');
        onClosed?.();
      }
    }
  );

  const thresholdHint = useMemo(() => {
    if (!decision || decision.method !== 'yes_no') return undefined;
    const parts: string[] = [];
    const threshold = THRESHOLD_META[decision.settings.threshold];
    if (threshold) parts.push(threshold);
    if (decision.settings.quorumPct > 0) parts.push(`参与率需 ≥ ${decision.settings.quorumPct}%`);
    return parts.join('，');
  }, [decision]);

  return { join, submit, doClose, thresholdHint };
}

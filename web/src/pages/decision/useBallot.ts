/**
 * 选票草稿控制器：草稿、编辑态、表单错误。
 * 仅在决策 id 变化时复位草稿；SSE 计数推送不会冲掉正在填写的内容。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BallotDraft } from './ballot';
import { initDraft } from './ballot';
import type { DecisionDTO } from './types';

export function useBallotController(decision: DecisionDTO | null) {
  const [draft, setDraftState] = useState<BallotDraft | null>(null);
  const [editing, setEditing] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);
  const prevIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const nextId = decision?.id;
    if (prevIdRef.current === nextId) return;
    prevIdRef.current = nextId;
    if (decision) {
      setDraftState(initDraft(decision));
      setEditing(false);
    } else {
      setDraftState(null);
      setEditing(false);
    }
    setVoteError(null);
  }, [decision]);

  const patch = useCallback((p: Partial<BallotDraft>) => {
    setDraftState((d) => (d ? ({ ...d, ...p } as BallotDraft) : d));
    setVoteError(null);
  }, []);

  const startEditing = useCallback(() => {
    if (!decision) return;
    setDraftState(initDraft(decision));
    setEditing(true);
    setVoteError(null);
  }, [decision]);

  const resetAfterVote = useCallback(() => {
    setEditing(false);
    setVoteError(null);
  }, []);

  return {
    draft,
    editing,
    voteError,
    setVoteError,
    patch,
    startEditing,
    resetAfterVote
  };
}

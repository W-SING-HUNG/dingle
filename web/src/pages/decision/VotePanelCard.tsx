/**
 * 左栏投票卡片：按 已结束 / 已取消 / 未加入 / 已投票 / 待投票 分支渲染。
 * 状态与动作按对象分组传入，避免 props 平铺下钻。
 */
import { Button, Card, Panel } from '../../ui';
import { Link } from '../../lib/router';
import type { BallotDraft, DraftPatch } from './ballot';
import { MyBallotCard } from './MyBallotCard';
import { VoteForm } from './VoteForm';
import type { DecisionDTO } from './types';

interface VotePanelCardProps {
  decision: DecisionDTO;
  ballot: {
    draft: BallotDraft | null;
    editing: boolean;
    voteError: string | null;
  };
  pending: { submit: boolean; join: boolean };
  flags: { canVote: boolean; showLogin: boolean };
  actions: {
    onPatch: (p: DraftPatch) => void;
    onStartEditing: () => void;
    onVote: () => void;
    onJoin: () => void;
    onLogin: () => void;
  };
  thresholdHint?: string;
}

export function VotePanelCard({
  decision,
  ballot,
  pending,
  flags,
  actions,
  thresholdHint
}: VotePanelCardProps) {
  const { draft, editing, voteError } = ballot;
  const { canVote, showLogin } = flags;
  const { onPatch, onStartEditing, onVote, onJoin, onLogin } = actions;

  const isOpen = decision.status === 'open';
  const isCanceled = decision.status === 'canceled';
  const hasVoted = Boolean(decision.myParticipant?.hasVoted || decision.myBallot);
  const title = isOpen ? (hasVoted ? '本人选票' : '参与投票') : '投票情况';

  return (
    <Card className="stack-4" padSm>
      <div className="row-between wrap">
        <h2 className="t-lg">{title}</h2>
      </div>

      {decision.status === 'closed' && (
        <Panel outline className="stack-1">
          <span>该决策已结束。</span>
          <Link className="t-sm muted" href={`/d/${decision.id}/result`}>
            查看完整结果 →
          </Link>
        </Panel>
      )}

      {isCanceled && (
        <Panel outline>
          <strong>该决策已被取消。</strong>
          <span className="t-sm muted"> 结果不再公布。</span>
        </Panel>
      )}

      {isOpen && !canVote && !isCanceled && (
        <Panel outline>
          <span className="t-sm muted">已到截止时间，投票通道已关闭。</span>
        </Panel>
      )}

      {isOpen && canVote && !decision.myParticipant && (
        <div className="stack-2">
          <p className="t-sm muted">
            {showLogin
              ? '该决策仅允许已登录用户参与；登录后即可加入并投票。'
              : '加入后即可投票；无需注册，填写昵称即可。'}
          </p>
          {showLogin ? (
            <Button variant="primary" onClick={onLogin}>
              前往登录
            </Button>
          ) : (
            <Button variant="primary" onClick={onJoin} loading={pending.join}>
              参与投票
            </Button>
          )}
        </div>
      )}

      {isOpen && canVote && decision.myParticipant && hasVoted && !editing && (
        <MyBallotCard decision={decision} canEdit={decision.settings.allowChange} onEdit={onStartEditing} />
      )}

      {isOpen && canVote && decision.myParticipant && (!hasVoted || editing) && draft && (
        <VoteForm
          decision={decision}
          draft={draft}
          onPatch={onPatch}
          onVote={onVote}
          pending={pending.submit}
          error={voteError}
          thresholdHint={thresholdHint}
        />
      )}
    </Card>
  );
}

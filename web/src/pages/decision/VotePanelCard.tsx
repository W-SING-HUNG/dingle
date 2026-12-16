/**
 * 左栏投票卡片：按 已结束 / 已取消 / 未加入 / 已投票 / 待投票 分支渲染。
 */
import { Button, Card, Panel } from '../../ui';
import { Link } from '../../lib/router';
import type { BallotDraft } from './ballot';
import { MyBallotCard } from './MyBallotCard';
import { VoteForm } from './VoteForm';
import type { DecisionDTO } from './types';

interface VotePanelCardProps {
  decision: DecisionDTO;
  draft: BallotDraft | null;
  editing: boolean;
  voteError: string | null;
  submitPending: boolean;
  joinPending: boolean;
  canVote: boolean;
  showLogin: boolean;
  onPatch: (p: Partial<BallotDraft>) => void;
  onStartEditing: () => void;
  onVote: () => void;
  onJoin: () => void;
  onLogin: () => void;
  thresholdHint?: string;
}

export function VotePanelCard({
  decision,
  draft,
  editing,
  voteError,
  submitPending,
  joinPending,
  canVote,
  showLogin,
  onPatch,
  onStartEditing,
  onVote,
  onJoin,
  onLogin,
  thresholdHint
}: VotePanelCardProps) {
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
          <span>这个决策已经结束。</span>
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
          <p className="t-sm muted">加入后即可投票；无需注册，填写昵称即可。</p>
          <Button variant="primary" onClick={onJoin} loading={joinPending}>
            参与投票
          </Button>
          {showLogin && (
            <Button variant="secondary" onClick={onLogin}>
              前往登录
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
          pending={submitPending}
          error={voteError}
          thresholdHint={thresholdHint}
        />
      )}
    </Card>
  );
}

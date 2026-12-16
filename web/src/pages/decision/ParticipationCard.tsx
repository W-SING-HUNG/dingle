/**
 * 参与情况卡片：进度、截止时间、名单可见性与参与者状态（左栏信息补充）。
 */
import { Avatar, Badge, Card, Panel, Progress } from '../../ui';
import { fmtDateTime } from '../../lib/format';
import { ANONYMITY_META } from './meta';
import type { DecisionDTO } from './types';

export function ParticipationCard({ decision }: { decision: DecisionDTO }) {
  const anonymity = ANONYMITY_META[decision.settings.anonymity];
  const participants = decision.participants;
  const pct = decision.participantCount
    ? Math.round((decision.votedCount / decision.participantCount) * 100)
    : 0;

  return (
    <Card className="stack-3" padSm>
      <h2 className="t-lg">参与情况</h2>

      <div className="stack-1">
        <div className="row-between t-sm">
          <span className="muted">参与进度</span>
          <span className="num" style={{ fontWeight: 700 }}>
            {decision.votedCount}/{decision.participantCount} 票 · {pct}%
          </span>
        </div>
        <Progress thin tone="jade" value={pct} label="参与进度" />
      </div>

      <Panel outline className="stack-1">
        <div className="row-between t-sm">
          <span className="muted">截止时间</span>
          <span>{decision.deadline ? fmtDateTime(decision.deadline) : '不限时'}</span>
        </div>
        <div className="row-between t-sm">
          <span className="muted">名单可见性</span>
          <Badge tone="outline">{anonymity.label}</Badge>
        </div>
      </Panel>

      {participants && participants.length > 0 ? (
        <div className="stack-2">
          <div className="row-between">
            <span className="t-sm muted">参与者</span>
            {decision.notVotedCount != null && (
              <span className="t-xs muted">未投票 {decision.notVotedCount} 人</span>
            )}
          </div>
          <ul className="dg-participants">
            {participants.map((p) => (
              <li key={p.id} className="row row-2">
                <Avatar name={p.name} size="sm" />
                <span className="t-sm grow">{p.name}</span>
                <span className={`t-xs ${p.hasVoted ? 'muted' : ''}`}>{p.hasVoted ? '已投' : '未投'}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="t-xs muted">{anonymity.hint}</p>
      )}
    </Card>
  );
}

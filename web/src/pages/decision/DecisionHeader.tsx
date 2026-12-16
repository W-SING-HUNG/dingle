/**
 * 决策页头部：方法 / 状态徽章、实时连接状态、标题、描述、创建者、截止时间与参与进度。
 */
import { Avatar, Badge, Button, Icon, Turnout } from '../../ui';
import { useCountdown, useDocTitle } from '../../lib/hooks';
import { METHOD_META, STATUS_META } from './meta';
import type { LiveStatus } from './useDecision';
import type { DecisionDTO } from './types';

export function DecisionHeader({
  decision,
  liveStatus,
  onReconnect
}: {
  decision: DecisionDTO;
  liveStatus: LiveStatus;
  onReconnect: () => void;
}) {
  const countdown = useCountdown(decision.deadline);
  useDocTitle(decision.title || '决策');

  const methodMeta = METHOD_META[decision.method];
  const statusMeta = STATUS_META[decision.status];
  const isOpen = decision.status === 'open';

  return (
    <header className="stack-3">
      <div className="row row-2 wrap">
        <Badge tone="outline">{methodMeta.label}</Badge>
        <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
        {isOpen && liveStatus === 'live' && <span className="dg-live">实时</span>}
        {isOpen && liveStatus === 'offline' && (
          <Button size="sm" variant="quiet" icon="alert" onClick={onReconnect} aria-label="重新连接实时更新">
            实时更新已断开，点击重连
          </Button>
        )}
        <span className="grow" />
        <Turnout voted={decision.votedCount} total={decision.participantCount} />
      </div>

      <h1 style={{ fontSize: 'var(--t-2xl)' }}>{decision.title}</h1>
      {decision.description ? (
        <p className="muted" style={{ maxWidth: 640 }}>
          {decision.description}
        </p>
      ) : null}

      <div className="row row-2 wrap" style={{ gap: 16 }}>
        <span className="row row-2 t-sm muted">
          <Avatar name={decision.owner?.name} avatar={decision.owner?.avatar} size="sm" />
          {decision.owner?.name || '匿名创建者'}
        </span>
        {decision.spaceName && <Badge tone="outline">{decision.spaceName}</Badge>}
        {decision.deadline && isOpen && (
          <span className="row row-2 t-sm muted">
            <Icon name="clock" size={14} />
            {countdown.text ? `剩 ${countdown.text}` : '已到截止时间'}
          </span>
        )}
      </div>
    </header>
  );
}

/**
 * 本人已投票卡片：回显已存选票，允许改票时提供入口。
 */
import { Badge, Button, Icon } from '../../ui';
import { echoChoice } from './ballot';
import type { DecisionDTO } from './types';

export function MyBallotCard({
  decision,
  canEdit,
  onEdit
}: {
  decision: DecisionDTO;
  canEdit: boolean;
  onEdit: () => void;
}) {
  if (!decision.myBallot) return null;

  const byId = (id: string) => decision.options.find((o) => o.id === id)?.label || id;
  const ranked =
    decision.method === 'ranking'
      ? ((decision.myBallot.payload.ranked as string[] | undefined) ?? []).map(byId)
      : null;

  return (
    <div className="stack-2 dc-ballot">
      <div className="dc-ballot__head">
        <span className="dc-ballot__icon">
          <Icon name="check-circle" size={18} />
        </span>
        <div className="grow">
          <strong className="dc-ballot__title">本人选票</strong>
          <span className="t-xs muted">本人已投票</span>
        </div>
        <Badge tone="jade" dot>
          已提交
        </Badge>
      </div>

      {ranked ? (
        <ol className="dc-ballot__list">
          {ranked.map((label, i) => (
            <li key={`${label}-${i}`}>
              <span className="num">{i + 1}</span>
              {label}
            </li>
          ))}
        </ol>
      ) : (
        <div className="dc-ballot__echo t-sm">{echoChoice(decision, decision.myBallot.payload)}</div>
      )}

      {canEdit ? (
        <Button size="sm" variant="secondary" icon="edit" onClick={onEdit}>
          修改本人选票
        </Button>
      ) : (
        <p className="t-xs muted">该决策不允许修改选票。</p>
      )}
    </div>
  );
}

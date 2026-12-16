/**
 * 本人已投票卡片：回显已存选票，允许改票时提供入口。
 */
import { Button, Panel } from '../../ui';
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
  return (
    <div className="stack-2">
      <Panel outline>
        <div className="eyebrow">本人已投票</div>
        <div className="t-sm" style={{ marginTop: 6 }}>
          {echoChoice(decision, decision.myBallot.payload)}
        </div>
      </Panel>
      {canEdit ? (
        <Button size="sm" variant="quiet" icon="edit" onClick={onEdit}>
          修改本人选票
        </Button>
      ) : (
        <p className="t-xs muted">该决策不允许修改选票。</p>
      )}
    </div>
  );
}

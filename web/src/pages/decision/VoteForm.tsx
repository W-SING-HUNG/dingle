/**
 * 选票表单容器：按投票方式分发到对应面板，播报表单错误，承接提交按钮。
 * 表单可由回车提交；提交中按钮禁用，配合 useAction 的 ref 锁防双击穿透。
 */
import type { ReactNode } from 'react';
import { Button, Icon } from '../../ui';
import type { BallotDraft, DraftPatch } from './ballot';
import { moveItem, pickDraft, toggleSet } from './ballot';
import {
  ApprovalPanel,
  BudgetPanel,
  RankingPanel,
  ScorePanel,
  SingleChoicePanel,
  YesNoPanel
} from './vote-panels';
import type { DecisionDTO } from './types';

interface VoteFormProps {
  decision: DecisionDTO;
  draft: BallotDraft;
  onPatch: (p: DraftPatch) => void;
  onVote: () => void;
  pending: boolean;
  error: string | null;
  thresholdHint?: string;
}

const YES_NO_LABEL: Record<string, string> = { yes: '赞成', no: '反对', abstain: '弃权' };

function summaryText(decision: DecisionDTO, draft: BallotDraft): string {
  const byId = (id: string) => decision.options.find((o) => o.id === id)?.label || id;
  switch (draft.kind) {
    case 'single':
      return draft.selected ? `已选择：${byId(draft.selected)}` : '尚未选择选项';
    case 'approval':
      return `已选 ${draft.selected.size} 项`;
    case 'ranking':
      return `已排 ${draft.ranked.length} 项`;
    case 'score':
      return `已打分 ${Object.values(draft.scores).filter((v) => v != null).length} 项`;
    case 'budget': {
      const spent = Object.values(draft.allocations).reduce((s, v) => s + Math.max(0, v || 0), 0);
      return `剩余 ${(decision.settings.maxPoints || 100) - spent} 点`;
    }
    case 'yes_no':
      return draft.choice ? `态度：${YES_NO_LABEL[draft.choice]}` : '尚未表态';
  }
}

export function VoteForm({ decision, draft, onPatch, onVote, pending, error, thresholdHint }: VoteFormProps) {
  const options = decision.options;

  let panel: ReactNode;
  switch (decision.method) {
    case 'single_choice': {
      const d = pickDraft(draft, 'single');
      panel = (
        <SingleChoicePanel
          options={options}
          selected={d.selected}
          onSelect={(id) => onPatch({ selected: id })}
        />
      );
      break;
    }
    case 'approval': {
      const d = pickDraft(draft, 'approval');
      panel = (
        <ApprovalPanel
          options={options}
          selected={d.selected}
          onToggle={(id) => onPatch({ selected: toggleSet(d.selected, id) })}
          onAll={() => onPatch({ selected: new Set(options.map((o) => o.id)) })}
          onNone={() => onPatch({ selected: new Set() })}
        />
      );
      break;
    }
    case 'ranking': {
      const d = pickDraft(draft, 'ranking');
      panel = (
        <RankingPanel
          options={options}
          ranked={d.ranked}
          onReorder={(from, to) => onPatch({ ranked: moveItem(d.ranked, from, to) })}
          onMove={(i, dir) => onPatch({ ranked: moveItem(d.ranked, i, dir) })}
          onReset={() => onPatch({ ranked: options.map((o) => o.id) })}
        />
      );
      break;
    }
    case 'score': {
      const d = pickDraft(draft, 'score');
      panel = (
        <ScorePanel
          options={options}
          scores={d.scores}
          onScore={(id, v) => {
            const scores = { ...d.scores };
            if (v == null) delete scores[id];
            else scores[id] = v;
            onPatch({ scores });
          }}
        />
      );
      break;
    }
    case 'budget': {
      const d = pickDraft(draft, 'budget');
      panel = (
        <BudgetPanel
          options={options}
          allocations={d.allocations}
          maxPoints={decision.settings.maxPoints || 100}
          onAlloc={(id, v) => onPatch({ allocations: { ...d.allocations, [id]: v } })}
        />
      );
      break;
    }
    case 'yes_no': {
      const d = pickDraft(draft, 'yes_no');
      panel = <YesNoPanel value={d.choice} onSelect={(v) => onPatch({ choice: v })} hint={thresholdHint} />;
      break;
    }
  }

  return (
    <form
      className="stack-3"
      onSubmit={(e) => {
        e.preventDefault();
        onVote();
      }}
    >
      {panel}
      {error && (
        <span className="dg-err" role="alert">
          <Icon name="alert" size={13} /> {error}
        </span>
      )}
      <div className="dc-vote-foot">
        <span className="t-sm muted">{summaryText(decision, draft)}</span>
        <Button type="submit" variant="primary" loading={pending} disabled={pending}>
          提交选票
        </Button>
      </div>
    </form>
  );
}

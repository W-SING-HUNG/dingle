/**
 * 结果页结论横幅与参与统计（结果页顶部）。
 */
import { Stat, Verdict } from '../../../ui';
import { verdictSubtitle, winnerLabels } from '../meta';
import type { DecisionDTO, Result } from '../types';

function verdictLabel(decision: DecisionDTO, result: Result): string {
  if (decision.method === 'yes_no') return result.passed ? '表决通过' : '未通过';
  if (decision.method === 'ranking') {
    return result.consistency?.condorcetWinnerExists ? 'Condorcet 胜者' : 'Schulze 胜者';
  }
  if (decision.method === 'approval') return '批准胜出';
  if (decision.method === 'score') return '平均分胜出';
  if (decision.method === 'budget') return '点数胜出';
  return '多数票胜出';
}

export function ResultSummary({ decision, result }: { decision: DecisionDTO; result: Result }) {
  const c = result.counts;
  const isYesNo = decision.method === 'yes_no';
  const winners = winnerLabels(result, decision.options);
  const verdictMain = isYesNo
    ? result.passed
      ? '表决通过'
      : '未通过'
    : winners.length
      ? winners.join('、')
      : '暂无胜者';
  const verdictTone: 'jade' | 'brand' | 'ink' = isYesNo ? (result.passed ? 'jade' : 'brand') : 'ink';

  return (
    <div className="stack-3">
      <Verdict label={verdictLabel(decision, result)} tone={verdictTone} sub={verdictSubtitle(result)}>
        {verdictMain}
      </Verdict>
      <div className="grid g4 rs-stats">
        <Stat
          label="参与人数"
          value={c.participants}
          unit="人"
          hint={c.invited > 0 ? `${c.invited} 人受邀` : undefined}
        />
        <Stat label="有效选票" value={c.voted} unit="票" />
        <Stat label="参与率" value={Math.round(c.participationPct)} unit="%" />
        <Stat
          label="法定人数"
          value={c.quorumMet ? '达标' : '未达'}
          tone={c.quorumMet ? 'jade' : undefined}
        />
      </div>
    </div>
  );
}

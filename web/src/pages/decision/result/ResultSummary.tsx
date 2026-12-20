/**
 * 结果页结论横幅与参与统计（结果页顶部）。
 */
import { Stat, Verdict } from '../../../ui';
import { verdictSubtitle, winnerLabels } from '../meta';
import type { DecisionDTO, Result } from '../types';

export function ResultSummary({ decision, result }: { decision: DecisionDTO; result: Result }) {
  const c = result.counts;
  const isYesNo = decision.method === 'yes_no';
  const winners = winnerLabels(result, decision.options);
  const verdictLabel = isYesNo ? '表决结果' : '最终胜者';
  const verdictMain = isYesNo
    ? result.passed
      ? '表决通过'
      : '未通过'
    : winners.length
      ? winners.join('、')
      : '暂无胜者';
  const verdictTone: 'jade' | 'brand' | 'ink' = isYesNo ? (result.passed ? 'jade' : 'brand') : 'ink';

  return (
    <>
      <Verdict label={verdictLabel} tone={verdictTone} sub={verdictSubtitle(result)}>
        {verdictMain}
      </Verdict>
      <div className="grid g4" style={{ gap: 12 }}>
        <Stat label="参与人数" value={c.participants} unit="人" />
        <Stat label="有效选票" value={c.voted} unit="票" />
        <Stat label="参与率" value={Math.round(c.participationPct)} unit="%" />
        <Stat
          label="法定人数"
          value={c.quorumMet ? '达标' : '未达'}
          tone={c.quorumMet ? 'jade' : undefined}
        />
      </div>
    </>
  );
}

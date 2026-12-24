/**
 * 结果页明细：排名、两两矩阵、计算方法、解释条目与完整性凭据。
 */
import { Card } from '../../../ui';
import { METHOD_META } from '../meta';
import { ResultBars, ResultExplanation, ResultIntegrity, ResultMatrix } from '../result-view';
import type { DecisionDTO, Result } from '../types';

export function ResultDetails({ decision, result }: { decision: DecisionDTO; result: Result }) {
  const algoNote =
    result.method === 'ranking'
      ? 'Schulze：先计算两两对比，再求最强路径，复杂度 O(n³)，结果满足 Condorcet 一致性。'
      : `聚合规则：${METHOD_META[result.method].algo}。`;

  return (
    <div className="stack-4">
      <Card className="stack-4" padSm>
        <h2 className="t-lg">得票分布</h2>
        <ResultBars result={result} />
      </Card>

      {result.method === 'ranking' && result.pairwise && (
        <Card className="stack-2" padSm>
          <h2 className="t-lg">两两偏好对比矩阵</h2>
          <p className="t-sm muted">格子数字表示偏好「行选项」胜过「列选项」的票数。</p>
          <div className="rs-matrix-wrap">
            <ResultMatrix result={result} options={decision.options} />
          </div>
        </Card>
      )}

      <Card className="stack-2" padSm>
        <h2 className="t-lg">计算方法</h2>
        <p className="t-sm muted">{algoNote}</p>
        <ResultExplanation result={result} />
      </Card>

      <Card className="stack-2" padSm>
        <h2 className="t-lg">完整性凭据</h2>
        <ResultIntegrity result={result} />
      </Card>
    </div>
  );
}

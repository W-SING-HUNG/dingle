/**
 * 结果页明细：排名、两两矩阵、计算方法、解释条目与完整性凭据。
 */
import { Card } from '../../../ui';
import { METHOD_META, algorithmName } from '../meta';
import { ResultBars, ResultExplanation, ResultIntegrity, ResultMatrix } from '../result-view';
import type { DecisionDTO, Result } from '../types';

export function ResultDetails({ decision, result }: { decision: DecisionDTO; result: Result }) {
  const algoNote =
    result.method === 'ranking'
      ? 'Schulze：先计算两两对比，再求最强路径，复杂度 O(n³)，结果满足 Condorcet 一致性。'
      : `聚合规则：${METHOD_META[result.method].algo}。`;

  return (
    <Card className="stack-4" padSm>
      <h2 className="t-lg">排名</h2>
      <ResultBars result={result} />

      {result.method === 'ranking' && result.pairwise && (
        <section className="stack-2">
          <h3 className="t-md">两两对比矩阵</h3>
          <ResultMatrix result={result} options={decision.options} />
        </section>
      )}

      <section className="stack-2">
        <h3 className="t-md">计算方法</h3>
        <p className="t-sm muted">
          {algoNote} 算法：{algorithmName(result)}。
        </p>
        <ResultExplanation result={result} />
      </section>

      <section className="stack-2">
        <h3 className="t-md">完整性凭据</h3>
        <ResultIntegrity result={result} />
      </section>
    </Card>
  );
}

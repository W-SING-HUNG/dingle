/**
 * 右栏实时结果预览：未公开 / 无选票 / 已取消 / 有结果四种分支收口。
 */
import { Card, Panel } from '../../ui';
import { Link } from '../../lib/router';
import { ResultBars, ResultExplanation, ResultIntegrity, ResultMatrix } from './result-view';
import type { DecisionDTO, Result } from './types';

export function ResultPreview({ decision, result }: { decision: DecisionDTO; result: Result | null }) {
  const showResult = decision.status === 'closed' || decision.settings.liveResult;

  return (
    <Card className="stack-4" padSm>
      <div className="row-between wrap">
        <h2 className="t-lg">当前结果</h2>
        <Link className="t-sm muted" href={`/d/${decision.id}/result`}>
          完整结果 →
        </Link>
      </div>

      {decision.status === 'canceled' ? (
        <Panel outline>
          <span className="t-sm muted">该决策已取消，结果不再公布。</span>
        </Panel>
      ) : !showResult ? (
        <Panel outline>
          <span className="t-sm muted">结果将在结束后公布。</span>
        </Panel>
      ) : !result || (result.counts?.voted ?? 0) === 0 ? (
        <Panel outline>
          <span className="t-sm muted">暂无选票，提交首张选票后此处更新。</span>
        </Panel>
      ) : (
        <div className="stack-3">
          <ResultBars result={result} />
          <ResultMatrix result={result} options={decision.options} />
          <ResultExplanation result={result} />
          <ResultIntegrity result={result} compact />
        </div>
      )}
    </Card>
  );
}

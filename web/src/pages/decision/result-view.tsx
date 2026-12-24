/**
 * 共享结果展示：横条排行、两两矩阵、解释与完整性信息。
 * 被 Decision（实时预览）与 DecisionResult（结果页）复用。
 */
import { BarList, PairwiseMatrix, Badge, CopyButton } from '../../ui';
import type { Result, ResultRow } from './types';
import { algorithmName } from './meta';

function winnerSet(result: Result): Set<string> {
  const ids = result.winners && result.winners.length ? result.winners : result.winner ? [result.winner] : [];
  return new Set(ids);
}

function statNote(row: ResultRow, method: Result['method']): string {
  const s = row.stats || {};
  switch (method) {
    case 'score':
      return s.avgScore != null
        ? `均分 ${Math.round(s.avgScore)} · 中位 ${Math.round(s.medianScore ?? 0)}`
        : '';
    case 'approval':
      return s.approvals != null ? `${s.approvals} 次批准` : '';
    case 'budget':
      return s.points != null ? `${s.points} 点` : '';
    case 'ranking':
      return s.firstPlace != null ? `${s.firstPlace} 次第首选` : '';
    default:
      return '';
  }
}

function unitLabel(method: Result['method']): string {
  switch (method) {
    case 'single_choice':
      return '票';
    case 'approval':
      return '次批准';
    case 'score':
      return '分';
    case 'budget':
      return '点';
    default:
      return '';
  }
}

export function ResultBars({ result, tone = 'brand' }: { result: Result; tone?: 'brand' | 'jade' }) {
  const winners = winnerSet(result);
  const items = (result.ranking || []).map((row) => ({
    label: row.label,
    value: Math.round(row.score * 10) / 10,
    share: Math.round((row.share ?? 0) * 100),
    note: statNote(row, result.method),
    lead: winners.has(row.optionId)
  }));
  return (
    <BarList
      items={items}
      tone={tone}
      showShare={false}
      formatValue={(v) => `${v}${unitLabel(result.method)}`}
    />
  );
}

export function ResultMatrix({
  result,
  options
}: {
  result: Result;
  options: { id: string; label: string }[];
}) {
  if (result.method !== 'ranking' || !result.pairwise) return null;
  return (
    <div className="stack-2">
      <PairwiseMatrix options={options} matrix={result.pairwise} winnerId={result.winner} />
      <p className="dg-matrix-hint t-xs muted">矩阵较宽时可左右滑动查看完整对比</p>
    </div>
  );
}

export function ResultExplanation({ result, compact = false }: { result: Result; compact?: boolean }) {
  const consistency = result.consistency;
  const lines = (result.explanation || []).slice(0, compact ? 2 : Infinity);
  return (
    <div className="stack-2">
      {lines.length > 0 && (
        <ul className="dg-explain-list">
          {lines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
      {result.method === 'ranking' && consistency && (
        <div className="row row-2 wrap" style={{ gap: 8 }}>
          {consistency.condorcetWinnerExists ? (
            <Badge tone="jade" icon="check-circle">
              存在 Condorcet 胜者
            </Badge>
          ) : (
            <Badge tone="gold" icon="info">
              无 Condorcet 胜者
            </Badge>
          )}
          {consistency.cycleDetected ? (
            <Badge tone="gold" icon="alert">
              检测到偏好循环
            </Badge>
          ) : (
            <Badge tone="jade" icon="check-circle">
              无偏好循环
            </Badge>
          )}
        </div>
      )}
    </div>
  );
}

export function ResultIntegrity({ result, compact = false }: { result: Result; compact?: boolean }) {
  const hash = result.integrity?.hash || '';
  const short = hash.length > 16 ? hash.slice(0, 16) : hash;
  return (
    <dl className="stack-1 rs-kv">
      <div className="rs-kv__row">
        <dt>算法</dt>
        <dd>{algorithmName(result)}</dd>
      </div>
      <div className="rs-kv__row">
        <dt>有效选票</dt>
        <dd className="num">{result.integrity?.ballotCount ?? result.counts.voted}</dd>
      </div>
      {!compact && (
        <div className="rs-kv__row">
          <dt>生成时间</dt>
          <dd>
            {result.integrity?.computedAt
              ? new Date(result.integrity.computedAt).toLocaleString('zh-CN')
              : '—'}
          </dd>
        </div>
      )}
      <div className="rs-kv__row">
        <dt>完整性哈希</dt>
        <dd>
          <span className="dg-copy-inline" title={hash}>
            {short}…
          </span>
          <CopyButton text={hash} label="复制" doneLabel="已复制" size="sm" variant="quiet" />
        </dd>
      </div>
    </dl>
  );
}

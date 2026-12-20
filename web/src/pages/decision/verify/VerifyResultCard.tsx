/**
 * 复核结果卡片：哈希一致性、胜者一致性与不一致明细。
 */
import { Badge, Card } from '../../../ui';

export interface VerifyResult {
  valid: boolean;
  recomputedHash: string | null;
  expectedHash: string | null;
  recomputedWinner: string | null;
  originalWinner: string | null;
  winnerMatches: boolean | null;
}

function shortHash(hash: string | null | undefined): string {
  return hash ? (hash.length > 18 ? `${hash.slice(0, 18)}…` : hash) : '—';
}

export function VerifyResultCard({ result }: { result: VerifyResult }) {
  return (
    <Card className="stack-3" padSm role="status" aria-live="polite" aria-atomic="true">
      <div className="row row-2 wrap">
        {result.valid ? (
          <Badge tone="jade" icon="check-circle">
            哈希一致
          </Badge>
        ) : (
          <Badge tone="brand" icon="x-circle">
            哈希不一致
          </Badge>
        )}
        <span className="t-sm muted">
          {result.valid ? '哈希一致，导出的选票与结果未被篡改。' : '选票或结果已被改动，或凭据来自不同版本。'}
        </span>
      </div>

      <dl className="dg-kv">
        <dt>记录中的哈希</dt>
        <dd>
          <span className="dg-copy-inline" title={result.expectedHash || ''}>
            {shortHash(result.expectedHash)}
          </span>
        </dd>
      </dl>
      <dl className="dg-kv">
        <dt>重算得到的哈希</dt>
        <dd>
          <span className="dg-copy-inline" title={result.recomputedHash || ''}>
            {shortHash(result.recomputedHash)}
          </span>
        </dd>
      </dl>
      <dl className="dg-kv">
        <dt>胜者是否一致</dt>
        <dd>
          {result.winnerMatches == null ? (
            '—'
          ) : result.winnerMatches ? (
            <Badge tone="jade">一致</Badge>
          ) : (
            <Badge tone="brand">不一致</Badge>
          )}
        </dd>
      </dl>
      {result.winnerMatches === false && (
        <p className="t-xs muted">
          记录胜者 {result.originalWinner || '—'}，重算胜者 {result.recomputedWinner || '—'}。
        </p>
      )}
    </Card>
  );
}

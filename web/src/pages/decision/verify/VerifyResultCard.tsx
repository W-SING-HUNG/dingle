/**
 * 复核结果卡片：哈希一致性、胜者一致性与不一致明细。
 */
import { Badge, Card, Icon } from '../../../ui';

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
  const valid = result.valid;
  return (
    <Card
      className="stack-3 vf-result"
      padSm
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-valid={valid ? 'true' : 'false'}
    >
      <div className="vf-result__head">
        <span className={`vf-result__icon ${valid ? 'is-ok' : 'is-bad'}`}>
          <Icon name={valid ? 'check-circle' : 'x-circle'} size={22} />
        </span>
        <div className="grow">
          <strong className="vf-result__title">{valid ? '核对一致' : '核对未通过'}</strong>
          <span className="t-sm muted">
            {valid ? '哈希一致，导出的选票与结果未被篡改。' : '选票或结果已被改动，或凭据来自不同版本。'}
          </span>
        </div>
        <Badge tone={valid ? 'jade' : 'brand'} icon={valid ? 'check-circle' : 'x-circle'}>
          {valid ? '哈希一致' : '哈希不一致'}
        </Badge>
      </div>

      <dl className="rs-kv">
        <div className="rs-kv__row">
          <dt>记录中的哈希</dt>
          <dd>
            <span className="dg-copy-inline" title={result.expectedHash || ''}>
              {shortHash(result.expectedHash)}
            </span>
          </dd>
        </div>
        <div className="rs-kv__row">
          <dt>重算得到的哈希</dt>
          <dd>
            <span className="dg-copy-inline" title={result.recomputedHash || ''}>
              {shortHash(result.recomputedHash)}
            </span>
          </dd>
        </div>
        <div className="rs-kv__row">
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
        </div>
      </dl>

      {result.winnerMatches === false && (
        <p className="t-xs muted">
          记录胜者 {result.originalWinner || '—'}，重算胜者 {result.recomputedWinner || '—'}。
        </p>
      )}
    </Card>
  );
}

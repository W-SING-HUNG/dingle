/**
 * 分账结果视图：AA 分账 / 权重分摊 / 物品分配 / 房租分摊。
 * 金额一律以「分」为输入，经 fmtCents 格式化展示。
 */
import { Avatar, Badge, BarList, CopyButton, EmptyState, Icon } from '../../ui';
import { fmtCents, pct } from '../../lib/format';
import type { AssignResult, BillResult, Kind, RentResult, ShareResult, SplitResult } from './types';

function BillResultView({ result }: { result: BillResult }) {
  const balances = (result.balances || []).map((b) => ({
    ...b,
    net: (Number(b.paidCents) || 0) - (Number(b.owesCents) || 0)
  }));
  const transfers = result.transfers || [];
  const transferCount = transfers.length;
  const transferTotal = transfers.reduce((s, t) => s + (Number(t.amountCents) || 0), 0);
  const settleText = [
    '结清清单',
    `总支出 ${fmtCents(result.totalCents)}`,
    ...balances.map(
      (b) =>
        `${b.name}：已付 ${fmtCents(b.paidCents)}，应付 ${fmtCents(b.owesCents)}，${
          b.net > 0
            ? `应收 ${fmtCents(Math.abs(b.net))}`
            : b.net < 0
              ? `应付 ${fmtCents(Math.abs(b.net))}`
              : '已结清'
        }`
    ),
    ...transfers.map((t) => `${t.fromName} → ${t.toName}：${fmtCents(t.amountCents)}`),
    `转账合计 ${fmtCents(transferTotal)}，共 ${transferCount} 笔`
  ].join('\n');
  return (
    <div className="stack-4">
      <div className="row-between wrap">
        <span className="tl-panel__title">成员结算</span>
        <CopyButton text={settleText} label="复制结清清单" />
      </div>
      <div className="tl-list">
        {balances.map((b) => (
          <div className="tl-balance" key={b.id}>
            <Avatar name={b.name} size="sm" />
            <div className="grow">
              <div className="tl-balance__name">{b.name}</div>
              <div className="tl-balance__meta">
                已付 {fmtCents(b.paidCents)} · 应付 {fmtCents(b.owesCents)}
              </div>
            </div>
            <span className={`tl-net ${b.net > 0 ? 'tl-net--in' : b.net < 0 ? 'tl-net--out' : ''}`}>
              {b.net > 0 ? '应收 ' : b.net < 0 ? '应付 ' : ''}
              {fmtCents(Math.abs(b.net))}
            </span>
          </div>
        ))}
      </div>

      {transfers.length === 0 ? (
        <div className="tl-callout">账目结清，无剩余应收应付。</div>
      ) : (
        <div className="tl-transfers">
          {transfers.map((t, i) => (
            <div className="tl-transfer" key={`${t.from}-${t.to}-${i}`}>
              <span>{t.fromName}</span>
              <span className="tl-transfer__arrow" aria-hidden="true">
                <Icon name="arrow-right" size={15} />
              </span>
              <span>{t.toName}</span>
              <span className="tl-transfer__amt">{fmtCents(t.amountCents)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="tl-total">
        <span className="tl-total__label">总支出</span>
        <span className="tl-total__value">{fmtCents(result.totalCents)}</span>
      </div>
      <div className="tl-total">
        <span className="tl-total__label">转账合计 · 共 {transferCount} 笔（最少转账方案）</span>
        <span className="tl-total__value">{fmtCents(transferTotal)}</span>
      </div>
    </div>
  );
}

function ShareResultView({ result }: { result: ShareResult }) {
  const shares = result.shares || [];
  const reconcile = Number(result.reconcileCents) || 0;
  return (
    <div className="stack-4">
      <BarList
        items={shares.map((s) => ({
          label: s.name,
          value: s.cents,
          share: s.pct,
          note: pct(s.pct)
        }))}
        formatValue={fmtCents}
      />
      {reconcile !== 0 ? (
        <div className="tl-callout">剩余尾差 {fmtCents(Math.abs(reconcile))} 未分摊，请核对总额与权重。</div>
      ) : null}
      <div className="tl-total">
        <span className="tl-total__label">合计 {fmtCents(result.totalCents)} · 分摊精确到分</span>
        <span className="tl-total__value">{fmtCents(result.totalCents)}</span>
      </div>
    </div>
  );
}

function AssignResultView({ result }: { result: AssignResult }) {
  const assignments = result.assignments || [];
  const unassigned = result.unassigned || [];
  return (
    <div className="stack-4">
      <div className="row-between wrap">
        <div className="tl-panel__title">分配结果</div>
        {result.envyFree ? (
          <Badge tone="jade" icon="check">
            零眼红（envy-free）
          </Badge>
        ) : (
          <Badge tone="brand" icon="alert">
            存在眼红
          </Badge>
        )}
      </div>

      <div className="tl-list">
        {assignments.map((a) => (
          <div className="tl-assign" key={a.itemId}>
            <div>
              <div className="tl-assign__item">{a.label}</div>
              <div className="tl-assign__who">分给 {a.memberName}</div>
            </div>
            <Badge tone="outline">第 {a.rank} 顺位</Badge>
          </div>
        ))}
        {unassigned.map((u) => (
          <div className="tl-assign" key={u.itemId}>
            <div className="tl-assign__item">{u.label}</div>
            <Badge tone="outline">未分配</Badge>
          </div>
        ))}
      </div>

      {Array.isArray(result.notes) && result.notes.length > 0 && (
        <ul className="tl-notes">
          {result.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

const RENT_VERDICT_HINT: Record<string, string> = {
  公平: '与平均分摊接近，分摊差距较小。',
  略偏: '存在一定差距，可通过协商调整。',
  需协商: '差距明显，可按房间价值重新协商分摊。'
};

function RentResultView({ result }: { result: RentResult }) {
  const shares = result.shares || [];
  const fairness = result.fairness || {};
  const verdict: string = fairness.verdict || '';
  return (
    <div className="stack-4">
      <BarList
        items={shares.map((s) => ({
          label: s.name,
          value: s.cents,
          share: s.pct,
          note: pct(s.pct)
        }))}
        formatValue={fmtCents}
      />
      <div className="tl-total">
        <span className="tl-total__label">房租总额</span>
        <span className="tl-total__value">{fmtCents(result.totalCents)}</span>
      </div>
      <div className="row-between wrap">
        <span className="tl-panel__hint">与平均分摊最多相差 {fairness.maxDiffPct ?? 0} 个百分点</span>
        <Badge tone={verdict === '公平' ? 'jade' : verdict === '略偏' ? 'gold' : 'brand'}>
          {verdict || '—'}
        </Badge>
      </div>
      {verdict ? <p className="tl-panel__hint">{RENT_VERDICT_HINT[verdict] || ''}</p> : null}
    </div>
  );
}

export function SplitResultView({ kind, result }: { kind: Kind; result: SplitResult }) {
  if (kind === 'bill' && 'balances' in result) return <BillResultView result={result} />;
  if (kind === 'share' && 'reconcileCents' in result) return <ShareResultView result={result} />;
  if (kind === 'assign' && 'assignments' in result) return <AssignResultView result={result} />;
  if ('fairness' in result) return <RentResultView result={result} />;
  return <EmptyState icon="scale" title="结果格式不匹配" desc="请切换分配类型后重新计算。" />;
}

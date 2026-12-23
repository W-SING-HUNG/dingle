/**
 * 只读态：按分配类型回显输入概况。金额以元字符串存于草稿，展示前换算为分再走 fmtCents。
 */
import { Avatar } from '../../ui';
import { fmtCents } from '../../lib/format';
import { centsOf, KIND_LABEL } from './draft';
import type { Draft, Kind } from './types';

export function ReadOnlyView({ kind, draft }: { kind: Kind; draft: Draft }) {
  if (kind === 'bill') {
    return (
      <div className="tl-panel stack-4">
        <div className="tl-panel__title">成员与支出</div>
        <div className="tl-list">
          {draft.bill.members.map((m) => (
            <div className="tl-row" key={m.id}>
              <Avatar name={m.name} size="sm" />
              <span className="grow">{m.name}</span>
            </div>
          ))}
        </div>
        <div className="tl-divider" />
        <div className="tl-list">
          {draft.bill.expenses.map((e) => {
            const payer = draft.bill.members.find((m) => m.id === e.payer)?.name || '—';
            const participants = e.participants
              .map((id) => draft.bill.members.find((m) => m.id === id)?.name)
              .filter(Boolean)
              .join('、');
            return (
              <div className="tl-row" key={e.id}>
                <span className="grow">
                  <span className="tl-row__primary">{e.label || '未命名支出'}</span>
                  <span className="tl-balance__meta">参与：{participants || '—'}</span>
                </span>
                <span className="tl-balance__meta">
                  {payer} 付 · {fmtCents(centsOf(e.amountYuan))}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (kind === 'share') {
    return (
      <div className="tl-panel stack-4">
        <div className="tl-panel__title">
          {draft.share.unit || KIND_LABEL.share} · 总额 {fmtCents(centsOf(draft.share.totalYuan))}
        </div>
        <div className="tl-list">
          {draft.share.members.map((m) => (
            <div className="tl-row" key={m.id}>
              <Avatar name={m.name} size="sm" />
              <span className="grow">{m.name}</span>
              <span className="tl-balance__meta">权重 {m.weight}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (kind === 'assign') {
    return (
      <div className="tl-panel stack-4">
        <div className="tl-panel__title">物品与偏好</div>
        <div className="tl-list">
          {draft.assign.members.map((m) => (
            <div className="tl-row" key={m.id}>
              <Avatar name={m.name} size="sm" />
              <span className="grow">{m.name}</span>
              <span className="tl-balance__meta">
                {(draft.assign.preferences[m.id] || [])
                  .map((id) => draft.assign.items.find((x) => x.id === id)?.label || id)
                  .join(' → ') || '无偏好'}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="tl-panel stack-4">
      <div className="tl-panel__title">房间与居住人</div>
      <div className="tl-list">
        {draft.rent.rooms.map((r) => (
          <div className="tl-row" key={r.id}>
            <span className="grow">{r.label || '未命名房间'}</span>
            <span className="tl-balance__meta">
              {draft.rent.members.find((m) => m.id === r.occupantId)?.name || '—'} ·{' '}
              {fmtCents(centsOf(r.valueYuan))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

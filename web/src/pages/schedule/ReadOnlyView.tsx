/**
 * 排班只读态：成员与时间段概况。
 */
import { Avatar, Panel } from '../../ui';
import { slotLabel } from './draft';
import type { SchedDraft } from './types';

export function ReadOnlyView({ draft }: { draft: SchedDraft }) {
  return (
    <>
      <Panel>
        <div className="tl-panel__title" style={{ marginBottom: 'var(--s-3)' }}>
          成员
        </div>
        <div className="tl-list">
          {draft.members.map((m) => (
            <div className="tl-row" key={m.id}>
              <Avatar name={m.name} size="sm" />
              <span className="grow">{m.name}</span>
              <span className="tl-balance__meta">
                最少 {m.min} · 最多 {m.max}
              </span>
            </div>
          ))}
        </div>
      </Panel>
      <Panel>
        <div className="tl-panel__title" style={{ marginBottom: 'var(--s-3)' }}>
          时间段
        </div>
        <div className="tl-list">
          {draft.slots.map((s) => (
            <div className="tl-row" key={s.id}>
              <span className="grow">{slotLabel(s.date)}</span>
              <span className="tl-balance__meta">需 {s.need} 人</span>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}

/**
 * 排班求解结果视图：评分环、班表、每人负载、约束与缺口、调整建议。
 */
import { Avatar, Badge, CopyButton, Icon, ScoreRing } from '../../ui';
import type { SchedDraft, SchedResult } from './types';

function Advice({ draft, result }: { draft: SchedDraft; result: SchedResult }) {
  if (!result || result.feasible) return null;
  const tips: string[] = [];
  for (const u of result.unmet || []) {
    const slot = draft.slots.find((s) => s.id === u.slotId);
    const need = slot?.need ?? u.need;
    tips.push(`将 ${u.label} 的需求人数从 ${need} 调整为 ${Math.max(0, need - u.missing)}`);
  }
  for (const v of result.violations || []) {
    if (v.type === 'soft' || v.type === 'hard') tips.push(v.message);
  }
  const unique = [...new Set(tips)];
  if (!unique.length) return null;
  return (
    <div className="tl-advice">
      <div className="tl-advice__title">当前约束下无解，可调整以下内容：</div>
      <ul>
        {unique.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

export function ScheduleResultView({ draft, result }: { draft: SchedDraft; result: SchedResult }) {
  const fairness = result.fairness || {};
  const assignments = result.assignments || [];
  const loads = result.loads || [];
  const violations = result.violations || [];
  const unmet = result.unmet || [];
  const scheduleText = [
    '排班表',
    ...assignments.map((a) => `${a.label}（${a.date}）：${a.memberNames.join('、') || '缺人'}`),
    ...loads.map((l) => `${l.name}：${l.count} 班`)
  ].join('\n');

  return (
    <div className="stack-5">
      {!result.feasible && (
        <div className="tl-callout" role="alert">
          <strong>当前条件下无法排出排班表。</strong>
          请调整成员可用性或各时间段需求人数；可减少连续班次约束、放宽成员不可用时段，或降低各时间段需求人数后重试。
        </div>
      )}
      <div className="row-between wrap">
        <div className="row row-4">
          <ScoreRing score={fairness.score ?? 0} sub={fairness.verdict || '—'} size={88} />
          <div className="stack-1">
            <div className="tl-panel__hint">负载区间</div>
            <div className="num tl-num--strong">
              {fairness.minLoad ?? 0} – {fairness.maxLoad ?? 0} 班
            </div>
            <div className="tl-panel__hint">班次标准差 {fairness.stdev ?? 0}</div>
          </div>
        </div>
        {result.feasible ? (
          <Badge tone="jade" icon="check">
            已排满
          </Badge>
        ) : (
          <Badge tone="brand" icon="alert">
            存在缺口
          </Badge>
        )}
        <CopyButton text={scheduleText} label="复制班表" />
      </div>

      <div>
        <div className="tl-panel__title tl-panel__title--mb3">班表</div>
        <div className="tl-schedule">
          {assignments.map((a) => {
            const slot = draft.slots.find((s) => s.id === a.slotId);
            const missing = Math.max(0, (slot?.need ?? a.memberNames.length) - a.memberNames.length);
            return (
              <div className="tl-slot" key={a.slotId}>
                <div className="tl-slot__head">
                  <span className="tl-slot__label">{a.label}</span>
                  <span className="tl-slot__date">{a.date}</span>
                </div>
                <div className="tl-slot__names">
                  {a.memberNames.map((name, i) => (
                    <span className="tl-name-chip" key={i}>
                      <Avatar name={name} size="sm" />
                      {name}
                    </span>
                  ))}
                  {missing > 0 && <span className="tl-missing">缺 {missing} 名成员</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <div className="tl-panel__title tl-panel__title--mb2">每人负载</div>
        <div className="stack-1">
          {loads.map((l) => {
            const m = draft.members.find((x) => x.id === l.memberId);
            const min = m?.min ?? 0;
            const max = m?.max ?? 0;
            const state = l.count > max ? 'over' : l.count < min ? 'under' : 'ok';
            const pctBar = max > 0 ? Math.min(100, (l.count / max) * 100) : 0;
            return (
              <div
                className={`tl-load ${state === 'over' ? 'tl-load--over' : state === 'under' ? 'tl-load--under' : ''}`}
                key={l.memberId}
              >
                <span className="tl-load__name">{l.name}</span>
                <div
                  className="tl-load__bar"
                  role="progressbar"
                  aria-label={`${l.name} 班次负载`}
                  aria-valuenow={l.count}
                  aria-valuemin={0}
                  aria-valuemax={max}
                >
                  <div className="tl-load__fill" style={{ width: `${pctBar}%` }} />
                </div>
                <span className="tl-load__meta">
                  {l.count} 班 · 最少 {min} 最多 {max}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {(violations.length > 0 || unmet.length > 0) && (
        <div>
          <div className="tl-panel__title tl-panel__title--mb2">约束与缺口</div>
          <div className="tl-violations">
            {unmet.map((u, i) => (
              <div className="tl-violation tl-violation--unmet" key={`u-${i}`}>
                <span className="tl-violation__icon">
                  <Icon name="alert" size={15} />
                </span>
                <span>
                  {u.label} 缺 {u.missing} 人
                </span>
              </div>
            ))}
            {violations
              .filter((v) => v.type !== 'unmet')
              .map((v, i) => (
                <div
                  className={`tl-violation ${v.type === 'hard' ? 'tl-violation--hard' : 'tl-violation--soft'}`}
                  key={`v-${i}`}
                >
                  <span className="tl-violation__icon">
                    <Icon name={v.type === 'hard' ? 'x-circle' : 'alert'} size={15} />
                  </span>
                  <span>{v.message}</span>
                </div>
              ))}
          </div>
        </div>
      )}

      <Advice draft={draft} result={result} />
    </div>
  );
}

/**
 * 排班求解结果视图：评分环、班表（矩阵视图 / 按日查看）、每人负载、约束与缺口、调整建议。
 */
import { useState } from 'react';
import { Avatar, Badge, CopyButton, Icon, ScoreRing, Segmented } from '../../ui';
import { slotLabel } from './draft';
import type { SchedDraft, SchedResult } from './types';

type View = 'matrix' | 'list';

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

/** 把「12/24 周四」拆成日期与星期两段；没有空格时原样作为日期。 */
function splitLabel(label: string): { day: string; wd: string } {
  const parts = label.trim().split(/\s+/);
  return { day: parts[0] || label, wd: parts.slice(1).join(' ') };
}

function MatrixView({ draft, result }: { draft: SchedDraft; result: SchedResult }) {
  const assignments = result.assignments || [];
  const members = draft.members;

  return (
    <div>
      {/* 可横向滚动的区域需要能用键盘聚焦，便于键盘用户滚动查看整周（可滚动区域模式） */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div className="tl-scroll-x tl-smat" tabIndex={0} role="region" aria-label="班表矩阵（可左右滚动）">
        <table className="tl-smat-table">
          <thead>
            <tr>
              <th scope="col" className="tl-smat__corner">
                成员
              </th>
              {assignments.map((a) => {
                const { day, wd } = splitLabel(a.label);
                return (
                  <th scope="col" key={a.slotId} className="tl-smat__head">
                    <span className="tl-smat__day">{day}</span>
                    {wd && <span className="tl-smat__wd">{wd}</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <th scope="row" className="tl-smat__who">
                  <Avatar name={m.name} size="sm" />
                  <span className="tl-smat__name">{m.name || '未命名'}</span>
                </th>
                {assignments.map((a) => {
                  const onDuty = (a.memberIds || []).includes(m.id) || a.memberNames.includes(m.name);
                  const av = draft.availability?.[m.id]?.[a.slotId];
                  const cls = onDuty ? 'is-on' : av === 'no' ? 'is-no' : 'is-free';
                  return (
                    <td key={a.slotId} className={`tl-mcell ${cls}`}>
                      {onDuty ? (
                        <>
                          <span className="tl-mcell__mark" aria-hidden="true">
                            值
                          </span>
                          <span className="sr-only">值班</span>
                        </>
                      ) : av === 'no' ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="sr-only">不可用</span>
                        </>
                      ) : (
                        <span className="sr-only">可排班</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tl-smat-hint">左右滑动可查看完整一周</p>
      <div className="tl-slegend">
        <span className="tl-slegend__item">
          <span className="tl-skey tl-skey--on" aria-hidden="true" />
          值班
        </span>
        <span className="tl-slegend__item">
          <span className="tl-skey tl-skey--no" aria-hidden="true" />
          不可用
        </span>
        <span className="tl-slegend__item">
          <span className="tl-skey" aria-hidden="true" />
          可排班
        </span>
      </div>
    </div>
  );
}

function ListView({ draft, result }: { draft: SchedDraft; result: SchedResult }) {
  const assignments = result.assignments || [];
  return (
    <div className="tl-schedule">
      {assignments.map((a) => {
        const slot = draft.slots.find((s) => s.id === a.slotId);
        const missing = Math.max(0, (slot?.need ?? a.memberNames.length) - a.memberNames.length);
        const { day, wd } = splitLabel(a.label);
        return (
          <div className="tl-slot" key={a.slotId}>
            <div className="tl-slot__head">
              <span className="tl-slot__label">
                {day} {wd}
              </span>
              <span className="tl-slot__date">需 {slot?.need ?? a.memberNames.length} 人</span>
            </div>
            <div className="tl-slot__names">
              {a.memberNames.map((name, i) => (
                <span className="tl-name-chip" key={i}>
                  <Avatar name={name} size="sm" />
                  {name}
                </span>
              ))}
              {missing > 0 && <span className="tl-missing">缺 {missing} 人</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ScheduleResultView({
  draft,
  result,
  title
}: {
  draft: SchedDraft;
  result: SchedResult;
  title?: string;
}) {
  const [view, setView] = useState<View>('matrix');
  const fairness = result.fairness || {};
  const assignments = result.assignments || [];
  const loads = result.loads || [];
  const violations = result.violations || [];
  const unmet = result.unmet || [];
  const scheduleText = [
    `【${(title || '').trim() || '排班表'}】`,
    ...assignments.map((a) => {
      const { day, wd } = splitLabel(a.label || slotLabel(a.date));
      return `${day} ${wd}：${a.memberNames.join('、') || '缺人'}`.trim();
    })
  ].join('\n');

  return (
    <div className="stack-5">
      {!result.feasible && (
        <div className="tl-callout" role="alert">
          <strong>当前条件下无法排出排班表。</strong>
          请调整成员可用性或各时间段需求人数；可减少连续班次约束、放宽成员不可用时段，或降低各时间段需求人数后重试。
        </div>
      )}
      <div className="tl-metrics">
        <div className="row row-4">
          <ScoreRing score={fairness.score ?? 0} sub={fairness.verdict || '—'} size={80} />
          <div className="stack-1">
            <div className="tl-panel__hint">负载区间</div>
            <div className="num tl-num--strong">
              {fairness.minLoad ?? 0} – {fairness.maxLoad ?? 0} 班
            </div>
            <div className="tl-panel__hint">班次标准差 {fairness.stdev ?? 0}</div>
          </div>
        </div>
        <div className="tl-metrics__side">
          {result.feasible ? (
            <Badge tone="jade" icon="check">
              已排满
            </Badge>
          ) : (
            <Badge tone="brand" icon="alert">
              部分未排满
            </Badge>
          )}
          <CopyButton text={scheduleText} label="复制班表文本" doneLabel="班表已复制" />
        </div>
      </div>

      <div>
        <div className="tl-sched-head">
          <div className="tl-panel__title">班表</div>
          <Segmented
            ariaLabel="班表视图"
            value={view}
            onChange={setView}
            options={[
              { value: 'matrix', label: '矩阵视图' },
              { value: 'list', label: '按日查看' }
            ]}
          />
        </div>
        {view === 'matrix' ? (
          <MatrixView draft={draft} result={result} />
        ) : (
          <ListView draft={draft} result={result} />
        )}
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

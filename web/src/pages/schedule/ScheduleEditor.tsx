/**
 * 排班编辑表单：成员、时间段、可用性矩阵、排班规则。
 * 只读写草稿，通过 onPatch 提交不可变更新。
 */
import { Fragment, type CSSProperties } from 'react';
import { Avatar, Button, Field, Icon, IconButton, Input, Panel } from '../../ui';
import { tempId } from '../../lib/id';
import { AVAIL_META, AVAIL_ORDER, nextAvail, slotLabel } from './draft';
import type { SchedDraft } from './types';

export type PatchDraft = (fn: (d: SchedDraft) => void) => void;

interface EditorProps {
  draft: SchedDraft;
  onPatch: PatchDraft;
}

const pad = (n: number) => String(n).padStart(2, '0');

function MembersPanel({ draft, onPatch }: EditorProps) {
  return (
    <Panel>
      <div className="tl-panel__head">
        <span className="tl-panel__title">成员</span>
        <span className="tl-panel__hint">每人可选最少 / 最多班次</span>
      </div>
      <div className="tl-list">
        {draft.members.map((m) => (
          <div className="tl-row" key={m.id}>
            <Input
              className="grow"
              value={m.name}
              aria-label="成员名字"
              placeholder="名字"
              maxLength={24}
              onChange={(e) =>
                onPatch((d) => {
                  const t = d.members.find((x) => x.id === m.id);
                  if (t) t.name = e.target.value;
                })
              }
            />
            <Field label="最少">
              <Input
                type="number"
                min="0"
                step="1"
                aria-label="最少班次"
                value={m.min}
                className="tl-num-input"
                onChange={(e) =>
                  onPatch((d) => {
                    const t = d.members.find((x) => x.id === m.id);
                    if (t) t.min = Math.max(0, Number(e.target.value) || 0);
                  })
                }
              />
            </Field>
            <Field label="最多">
              <Input
                type="number"
                min="0"
                step="1"
                aria-label="最多班次"
                value={m.max}
                className="tl-num-input"
                onChange={(e) =>
                  onPatch((d) => {
                    const t = d.members.find((x) => x.id === m.id);
                    if (t) t.max = Math.max(0, Number(e.target.value) || 0);
                  })
                }
              />
            </Field>
            <IconButton
              name="trash"
              label="删除成员"
              disabled={draft.members.length <= 1}
              onClick={() =>
                onPatch((d) => {
                  d.members = d.members.filter((x) => x.id !== m.id);
                  delete d.availability[m.id];
                })
              }
            />
          </div>
        ))}
      </div>
      <Button
        variant="quiet"
        size="sm"
        icon="plus"
        className="tl-add"
        onClick={() =>
          onPatch((d) => {
            const id = tempId('m');
            d.members.push({ id, name: '', min: 1, max: 3 });
            d.availability[id] = {};
            d.slots.forEach((s) => {
              d.availability[id][s.id] = 'ok';
            });
          })
        }
      >
        添加成员
      </Button>
    </Panel>
  );
}

function SlotsPanel({ draft, onPatch }: EditorProps) {
  return (
    <Panel>
      <div className="tl-panel__head">
        <span className="tl-panel__title">时间段</span>
        <span className="tl-panel__hint">日期与标签自动生成</span>
      </div>
      <div className="tl-list">
        {draft.slots.map((s) => (
          <div className="tl-row" key={s.id}>
            <Input
              type="date"
              aria-label="日期"
              value={s.date}
              onChange={(e) =>
                onPatch((d) => {
                  const t = d.slots.find((x) => x.id === s.id);
                  if (t) t.date = e.target.value;
                })
              }
            />
            <span className="tl-balance__meta nowrap">{slotLabel(s.date)}</span>
            <Field label="需求人数">
              <Input
                type="number"
                min="0"
                step="1"
                aria-label="需求人数"
                value={s.need}
                className="tl-num-input"
                onChange={(e) =>
                  onPatch((d) => {
                    const t = d.slots.find((x) => x.id === s.id);
                    if (t) t.need = Math.max(0, Number(e.target.value) || 0);
                  })
                }
              />
            </Field>
            <Input
              className="grow"
              value={s.skills.join('、')}
              aria-label="技能标签"
              placeholder="技能（选填，逗号分隔）"
              onChange={(e) =>
                onPatch((d) => {
                  const t = d.slots.find((x) => x.id === s.id);
                  if (t) {
                    t.skills = e.target.value
                      .split(/[,，、\s]+/)
                      .map((x) => x.trim())
                      .filter(Boolean);
                  }
                })
              }
            />
            <IconButton
              name="trash"
              label="删除时间段"
              onClick={() =>
                onPatch((d) => {
                  d.slots = d.slots.filter((x) => x.id !== s.id);
                })
              }
            />
          </div>
        ))}
      </div>
      <Button
        variant="quiet"
        size="sm"
        icon="plus"
        className="tl-add"
        onClick={() =>
          onPatch((d) => {
            const last = d.slots[d.slots.length - 1]?.date;
            const next = last ? new Date(`${last}T00:00:00`) : new Date();
            if (!last) next.setDate(new Date().getDate() + d.slots.length);
            else next.setDate(next.getDate() + 1);
            const id = tempId('s');
            d.slots.push({
              id,
              date: `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`,
              need: 1,
              skills: []
            });
            d.members.forEach((m) => {
              d.availability[m.id] = d.availability[m.id] || {};
              d.availability[m.id][id] = 'ok';
            });
          })
        }
      >
        添加时间段
      </Button>
    </Panel>
  );
}

function MatrixPanel({ draft, onPatch }: EditorProps) {
  const cols = draft.slots.length;
  const cycleAvail = (mid: string, sid: string) => {
    const cur = draft.availability[mid]?.[sid] ?? 'ok';
    onPatch((d) => {
      d.availability[mid] = d.availability[mid] || {};
      d.availability[mid][sid] = nextAvail(cur);
    });
  };
  return (
    <Panel>
      <div className="tl-panel__head">
        <span className="tl-panel__title">可用性矩阵</span>
        <span className="tl-panel__hint">点格子循环切换，空格同样可切换</span>
      </div>
      <div className="tl-legend" aria-label="可用性图例">
        {AVAIL_ORDER.map((v) => (
          <span className="tl-legend__item" key={v}>
            <span className="tl-dot" data-state={v} />
            {AVAIL_META[v].icon ? <Icon name={AVAIL_META[v].icon} size={12} /> : null}
            {AVAIL_META[v].label}
          </span>
        ))}
      </div>
      <div
        className="tl-matrix tl-scroll-x"
        role="group"
        aria-label="成员与时间段可用性（窄屏可横向滚动）"
        tabIndex={0}
      >
        <div className="tl-matrix__grid" style={{ '--cols': cols } as CSSProperties}>
          <div className="tl-matrix__head" aria-hidden="true" />
          {draft.slots.map((s) => (
            <div className="tl-matrix__head" key={s.id} aria-hidden="true">
              {slotLabel(s.date)}
            </div>
          ))}
          {draft.members.map((m) => (
            <Fragment key={m.id}>
              <div className="tl-matrix__who">
                <Avatar name={m.name} size="sm" />
                <span className="truncate">{m.name || '未命名'}</span>
              </div>
              {draft.slots.map((s) => {
                const state = draft.availability[m.id]?.[s.id] ?? 'ok';
                const meta = AVAIL_META[state];
                return (
                  <button
                    key={`${m.id}-${s.id}`}
                    type="button"
                    className="tl-cell"
                    data-state={state}
                    aria-label={`${m.name || '未命名'} · ${slotLabel(s.date)}：${meta.label}，点击切换`}
                    aria-pressed={state !== 'ok'}
                    onClick={() => cycleAvail(m.id, s.id)}
                  >
                    <Icon name={meta.icon} size={16} />
                  </button>
                );
              })}
            </Fragment>
          ))}
        </div>
      </div>
    </Panel>
  );
}

function RulesPanel({ draft, onPatch }: EditorProps) {
  return (
    <Panel>
      <div className="tl-panel__head">
        <span className="tl-panel__title">排班规则</span>
      </div>
      <div className="tl-row">
        <Field label="最多连续天数" className="grow">
          <Input
            type="number"
            min="1"
            step="1"
            aria-label="最多连续天数"
            value={draft.rules.maxConsecutiveDays}
            onChange={(e) =>
              onPatch((d) => {
                d.rules.maxConsecutiveDays = Math.max(1, Number(e.target.value) || 1);
              })
            }
          />
        </Field>
        <Field label="均衡容差" className="grow">
          <Input
            type="number"
            min="0"
            step="1"
            aria-label="均衡容差"
            value={draft.rules.balanceTolerance}
            onChange={(e) =>
              onPatch((d) => {
                d.rules.balanceTolerance = Math.max(0, Number(e.target.value) || 0);
              })
            }
          />
        </Field>
      </div>
    </Panel>
  );
}

export function ScheduleEditor({ draft, onPatch }: EditorProps) {
  return (
    <>
      <MembersPanel draft={draft} onPatch={onPatch} />
      <SlotsPanel draft={draft} onPatch={onPatch} />
      <MatrixPanel draft={draft} onPatch={onPatch} />
      <RulesPanel draft={draft} onPatch={onPatch} />
    </>
  );
}

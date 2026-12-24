/**
 * 六种投票方式的选票面板。父组件持有 draft 与提交逻辑，本模块只负责交互与展示。
 * 单选 / 表决按 APG Radio Group 模式实现：组内仅当前选中项进入 Tab 序列，
 * 方向键循环移动并选中，Home / End 跳转首尾；排序上移 / 下移按钮同样键盘可达。
 */
import { useRef, useState, type KeyboardEvent } from 'react';
import { Button, IconButton, Input, Panel } from '../../ui';
import type { DecisionOption } from './types';

interface RadioItem<T extends string> {
  id: T;
  label: string;
  note?: string;
}

/**
 * 单选组键盘与焦点管理（APG Radio Group）。
 * 焦点随方向键移动并同步选中；未选中任何项时，首项进入 Tab 序列。
 */
function useRadioGroup<T extends string>(
  items: readonly RadioItem<T>[],
  value: T | null,
  onSelect: (id: T) => void
) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeIndex = items.findIndex((i) => i.id === value);
  const hasValue = activeIndex >= 0;

  const focusItem = (index: number) => {
    const item = items[index];
    if (!item) return;
    onSelect(item.id);
    refs.current[index]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = items.length - 1;
    let next = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = index === last ? 0 : index + 1;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = index === 0 ? last : index - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    if (next < 0) return;
    event.preventDefault();
    focusItem(next);
  };

  const tabIndexFor = (index: number) => (hasValue ? (index === activeIndex ? 0 : -1) : index === 0 ? 0 : -1);

  return { refs, onKeyDown, tabIndexFor };
}

/* ------------------------------ 单选 ------------------------------ */

export function SingleChoicePanel({
  options,
  selected,
  onSelect,
  disabled
}: {
  options: DecisionOption[];
  selected: string | null;
  onSelect: (id: string) => void;
  disabled?: boolean;
}) {
  const radio = useRadioGroup(options, selected, onSelect);
  return (
    <div className="stack-2 dc-choice-list" role="radiogroup" aria-label="选择一个选项">
      {options.map((opt, i) => {
        const active = selected === opt.id;
        return (
          <button
            ref={(el) => {
              radio.refs.current[i] = el;
            }}
            key={opt.id}
            type="button"
            disabled={disabled}
            role="radio"
            aria-checked={active}
            tabIndex={radio.tabIndexFor(i)}
            className="dc-vote-card"
            data-active={active}
            onClick={() => onSelect(opt.id)}
            onKeyDown={(e) => radio.onKeyDown(e, i)}
          >
            <span className="dc-vote-card__radio" aria-hidden="true" />
            <span className="grow">
              <span className="dc-vote-card__title">{opt.label}</span>
              {opt.note ? <span className="dc-vote-card__note">{opt.note}</span> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------ 批准 ------------------------------ */

export function ApprovalPanel({
  options,
  selected,
  onToggle,
  onAll,
  onNone,
  disabled
}: {
  options: DecisionOption[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  onAll: () => void;
  onNone: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="stack-2" role="group" aria-label="选择可接受的选项">
      <div className="row-between wrap">
        <span className="t-sm muted">已勾选 {selected.size} 个可接受选项</span>
        <div className="row row-2">
          <Button size="sm" variant="quiet" onClick={onAll} disabled={disabled}>
            全选
          </Button>
          <Button size="sm" variant="quiet" onClick={onNone} disabled={disabled}>
            全不选
          </Button>
        </div>
      </div>
      <div className="stack-2 dc-choice-list">
        {options.map((opt) => {
          const active = selected.has(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              disabled={disabled}
              role="checkbox"
              aria-checked={active}
              className="dc-vote-card"
              data-active={active}
              onClick={() => onToggle(opt.id)}
            >
              <span className="dc-vote-card__check" aria-hidden="true">
                {active ? '✓' : ''}
              </span>
              <span className="grow">
                <span className="dc-vote-card__title">{opt.label}</span>
                {opt.note ? <span className="dc-vote-card__note">{opt.note}</span> : null}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------ 排序 ------------------------------ */

export function RankingPanel({
  options,
  ranked,
  onReorder,
  onMove,
  onReset,
  disabled
}: {
  options: DecisionOption[];
  ranked: string[];
  onReorder: (from: number, to: number) => void;
  onMove: (index: number, dir: -1 | 1) => void;
  onReset: () => void;
  disabled?: boolean;
}) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const labelOf = (id: string) => options.find((o) => o.id === id)?.label || id;

  return (
    <div className="stack-2">
      <div className="row-between wrap">
        <span className="t-sm muted">点击箭头调整顺序，最上面是你最偏好的选项。</span>
        <Button size="sm" variant="quiet" onClick={onReset} disabled={disabled}>
          恢复默认顺序
        </Button>
      </div>
      <ol className="dc-rank-list">
        {ranked.map((id, i) => (
          <li
            key={id}
            className="dc-rank-row"
            draggable={!disabled}
            onDragStart={(e) => {
              setDragIndex(i);
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragEnd={() => setDragIndex(null)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (dragIndex !== null) onReorder(dragIndex, i);
              setDragIndex(null);
            }}
            data-dragging={dragIndex === i ? 'true' : 'false'}
          >
            <span className="dc-rank-row__grip" aria-hidden="true">
              ⋮⋮
            </span>
            <span className={`dc-rank-row__idx num ${i === 0 ? 'is-first' : ''}`}>{i + 1}</span>
            <span className="grow">
              <span className="dc-vote-card__title">{labelOf(id)}</span>
            </span>
            <span className="dc-rank-row__btns">
              <IconButton
                name="chevron-up"
                label={`上移：${labelOf(id)}`}
                disabled={disabled || i === 0}
                onClick={() => onMove(i, -1)}
              />
              <IconButton
                name="chevron-down"
                label={`下移：${labelOf(id)}`}
                disabled={disabled || i === ranked.length - 1}
                onClick={() => onMove(i, 1)}
              />
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ------------------------------ 评分 ------------------------------ */

export function ScorePanel({
  options,
  scores,
  onScore,
  disabled
}: {
  options: DecisionOption[];
  scores: Record<string, number>;
  onScore: (id: string, value: number | null) => void;
  disabled?: boolean;
}) {
  return (
    <div className="stack-3">
      {options.map((opt) => {
        const raw = scores[opt.id];
        const has = raw != null && raw !== undefined;
        const valueText = has ? `${raw} 分` : '未打分';
        return (
          <div key={opt.id} className="dc-score-row">
            <div className="row-between">
              <span className="dc-vote-card__title">{opt.label}</span>
              <span className={`dc-score-row__val num ${has ? '' : 'is-empty'}`}>
                {has ? `${raw} 分` : '未打分'}
              </span>
            </div>
            <div className="dc-score-row__ctl">
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                aria-label={`${opt.label} 评分滑杆`}
                aria-valuetext={valueText}
                disabled={disabled}
                value={has ? raw : 0}
                onChange={(e) => onScore(opt.id, Number(e.target.value))}
                className="dc-range grow"
              />
              <Input
                type="number"
                min={0}
                max={100}
                aria-label={`${opt.label} 分数`}
                className="dc-score-row__input"
                disabled={disabled}
                value={has ? raw : ''}
                placeholder="—"
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === '') onScore(opt.id, null);
                  else {
                    const n = Number(v);
                    if (Number.isFinite(n)) onScore(opt.id, Math.max(0, Math.min(100, Math.round(n))));
                  }
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------ 预算 ------------------------------ */

export function BudgetPanel({
  options,
  allocations,
  maxPoints,
  onAlloc,
  disabled
}: {
  options: DecisionOption[];
  allocations: Record<string, number>;
  maxPoints: number;
  onAlloc: (id: string, value: number) => void;
  disabled?: boolean;
}) {
  const spent = options.reduce((sum, o) => sum + Math.max(0, allocations[o.id] || 0), 0);
  const remaining = maxPoints - spent;
  const over = remaining < 0;
  const pct = Math.min(100, Math.round((Math.max(0, spent) / maxPoints) * 100));

  return (
    <div className="stack-3">
      <div className={`dc-budget-meter ${over ? 'is-over' : ''}`}>
        <div className="row-between t-sm">
          <span>
            已分配 <span className="num">{spent}</span> / {maxPoints} 点
          </span>
          <span className="num" style={{ fontWeight: 700 }}>
            剩余 {remaining} 点
          </span>
        </div>
        <div
          className="dc-budget-meter__bar"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span style={{ width: `${pct}%` }} />
        </div>
        {over && <span className="dc-err">点数超出 {maxPoints} 上限，请减少分配点数。</span>}
      </div>
      {options.map((opt) => {
        const v = allocations[opt.id] || 0;
        return (
          <div key={opt.id} className="dc-budget-row">
            <div className="row-between">
              <span className="dc-vote-card__title">{opt.label}</span>
              <span className="num" style={{ fontWeight: 700 }}>
                {v} 点
              </span>
            </div>
            <div className="dc-budget-row__ctl">
              <Button
                size="sm"
                variant="secondary"
                icon="minus"
                className="dc-step-btn"
                aria-label={`${opt.label} 减少 10 点`}
                disabled={disabled || v < 10}
                onClick={() => onAlloc(opt.id, Math.max(0, v - 10))}
              >
                10
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon="minus"
                className="dc-step-btn"
                aria-label={`${opt.label} 减少 1 点`}
                disabled={disabled || v <= 0}
                onClick={() => onAlloc(opt.id, Math.max(0, v - 1))}
              >
                1
              </Button>
              <span className="dc-budget-row__num num">{v} 点</span>
              <Button
                size="sm"
                variant="secondary"
                icon="plus"
                className="dc-step-btn"
                aria-label={`${opt.label} 增加 1 点`}
                disabled={disabled || over}
                onClick={() => onAlloc(opt.id, v + 1)}
              >
                1
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon="plus"
                className="dc-step-btn"
                aria-label={`${opt.label} 增加 10 点`}
                disabled={disabled || over}
                onClick={() => onAlloc(opt.id, v + 10)}
              >
                10
              </Button>
            </div>
            <div className="dc-budget-row__bar" aria-hidden="true">
              <span style={{ width: `${Math.min(100, Math.max(0, (v / maxPoints) * 100))}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------ 表决 ------------------------------ */

const YES_NO_ITEMS = [
  { id: 'yes', label: '赞成', desc: '同意通过' },
  { id: 'no', label: '反对', desc: '不通过' },
  { id: 'abstain', label: '弃权', desc: '不表态' }
] as const;

export function YesNoPanel({
  value,
  onSelect,
  disabled,
  hint
}: {
  value: 'yes' | 'no' | 'abstain' | null;
  onSelect: (v: 'yes' | 'no' | 'abstain') => void;
  disabled?: boolean;
  hint?: string;
}) {
  const radio = useRadioGroup(YES_NO_ITEMS, value, onSelect);
  return (
    <div className="stack-2">
      {hint ? (
        <Panel outline>
          <span className="t-sm muted">{hint}</span>
        </Panel>
      ) : null}
      <div className="dc-yn-grid" role="radiogroup" aria-label="表决态度">
        {YES_NO_ITEMS.map((opt, i) => {
          const active = value === opt.id;
          return (
            <button
              ref={(el) => {
                radio.refs.current[i] = el;
              }}
              key={opt.id}
              type="button"
              disabled={disabled}
              role="radio"
              aria-checked={active}
              tabIndex={radio.tabIndexFor(i)}
              className="dc-vote-card dc-yn-card"
              data-active={active}
              onClick={() => onSelect(opt.id)}
              onKeyDown={(e) => radio.onKeyDown(e, i)}
            >
              <span className="dc-vote-card__title">{opt.label}</span>
              <span className="dc-vote-card__note">{opt.desc}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

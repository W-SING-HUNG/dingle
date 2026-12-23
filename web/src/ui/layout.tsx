/**
 * UI Kit — 版式与展示组件
 */
import { useId, useRef, type ComponentPropsWithoutRef, type ElementType, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { Button } from './core';
import { avatarColor, initials } from '../lib/format';

export function Card({
  children,
  className = '',
  flat,
  hover,
  ink,
  brand,
  padSm,
  as: Tag = 'div',
  ...rest
}: {
  children: ReactNode;
  className?: string;
  flat?: boolean;
  hover?: boolean;
  ink?: boolean;
  brand?: boolean;
  padSm?: boolean;
  as?: ElementType;
} & Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className'>) {
  const cls = [
    'dg-card',
    flat ? 'dg-card--flat' : '',
    hover ? 'dg-card--hover' : '',
    ink ? 'dg-card--ink' : '',
    brand ? 'dg-card--brand' : '',
    padSm ? 'dg-card--pad-sm' : '',
    className
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <Tag className={cls} {...rest}>
      {children}
    </Tag>
  );
}

export function Panel({
  children,
  className = '',
  outline
}: {
  children: ReactNode;
  className?: string;
  outline?: boolean;
}) {
  return <div className={`dg-panel ${outline ? 'dg-panel--outline' : ''} ${className}`}>{children}</div>;
}

export function Badge({
  children,
  tone = 'default',
  size,
  icon,
  dot = false,
  className = ''
}: {
  children: ReactNode;
  tone?: 'default' | 'brand' | 'jade' | 'gold' | 'ink' | 'outline';
  size?: 'lg';
  icon?: IconName;
  dot?: boolean;
  className?: string;
}) {
  const cls = [
    'dg-badge',
    tone !== 'default' ? `dg-badge--${tone}` : '',
    size === 'lg' ? 'dg-badge--lg' : '',
    className
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <span className={cls}>
      {dot ? <span className="dg-badge__dot" aria-hidden="true" /> : null}
      {icon ? <Icon name={icon} size={12} /> : null}
      {children}
    </span>
  );
}

export function Alert({
  tone = 'info',
  title,
  children,
  action,
  className = ''
}: {
  tone?: 'info' | 'success' | 'warning' | 'danger';
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const icon: IconName =
    tone === 'success' ? 'check-circle' : tone === 'warning' || tone === 'danger' ? 'alert' : 'info';
  return (
    <div
      className={`dg-alert dg-alert--${tone} ${className}`.trim()}
      role={tone === 'danger' ? 'alert' : 'status'}
    >
      <span className="dg-alert__icon" aria-hidden="true">
        <Icon name={icon} size={16} />
      </span>
      <div className="dg-alert__body">
        {title ? <div className="dg-alert__title">{title}</div> : null}
        {children ? <div className="dg-alert__desc">{children}</div> : null}
      </div>
      {action ? <div className="dg-alert__action">{action}</div> : null}
    </div>
  );
}

export function Avatar({
  name,
  avatar,
  size = 'md',
  ring,
  title
}: {
  name?: string | null;
  avatar?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  ring?: boolean;
  title?: string;
}) {
  const cls = ['dg-av', size !== 'md' ? `dg-av--${size}` : '', ring ? 'dg-av--ring' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <span
      className={cls}
      style={{ background: avatarColor(avatar || name) }}
      title={title || name || undefined}
      role="img"
      aria-label={name || '匿名'}
    >
      {initials(name)}
    </span>
  );
}

export function AvatarGroup({
  people,
  max = 4,
  size = 'sm'
}: {
  people: { name?: string | null; avatar?: string | null }[];
  max?: number;
  size?: 'sm' | 'md';
}) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <span className="dg-avgroup">
      {shown.map((p, i) => (
        <Avatar key={i} name={p.name} avatar={p.avatar} size={size} />
      ))}
      {rest > 0 ? (
        <span className={`dg-av dg-avmore ${size === 'sm' ? 'dg-av--sm' : ''}`}>+{rest}</span>
      ) : null}
    </span>
  );
}

export function Tabs<T extends string>({
  value,
  items,
  onChange,
  ariaLabel,
  panels,
  variant = 'line'
}: {
  value: T;
  items: { value: T; label: ReactNode; count?: number }[];
  onChange: (v: T) => void;
  ariaLabel?: string;
  /** 各选项对应的面板内容；传入后由组件渲染 role="tabpanel" 并与标签互相关联 */
  panels?: Record<T, ReactNode>;
  /** line 为底部指示条式（默认）；segment 为分段按钮组式 */
  variant?: 'line' | 'segment';
}) {
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const baseId = useId();
  const activeIndex = Math.max(
    0,
    items.findIndex((it) => it.value === value)
  );

  // 键盘操作：左右/上下方向键循环切换，Home/End 跳到首尾（WAI-ARIA tabs 模式）
  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = items.length - 1;
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = index === last ? 0 : index + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = index === 0 ? last : index - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    if (next < 0) return;
    e.preventDefault();
    onChange(items[next].value);
    btnRefs.current[next]?.focus();
  };

  return (
    <div>
      <div
        className={variant === 'segment' ? 'dg-tabs dg-tabs--segment' : 'dg-tabs'}
        role="tablist"
        aria-label={ariaLabel}
      >
        {items.map((it, i) => {
          const tabId = `${baseId}-tab-${i}`;
          const panelId = `${baseId}-panel-${i}`;
          return (
            <button
              key={it.value}
              ref={(el) => {
                btnRefs.current[i] = el;
              }}
              id={tabId}
              aria-controls={panelId}
              role="tab"
              aria-selected={value === it.value}
              tabIndex={value === it.value ? 0 : -1}
              className="dg-tab"
              onClick={() => onChange(it.value)}
              onKeyDown={(e) => onKeyDown(e, i)}
            >
              {it.label}
              {typeof it.count === 'number' ? <span className="dg-tabs__count">{it.count}</span> : null}
            </button>
          );
        })}
      </div>
      {panels ? (
        <div
          role="tabpanel"
          id={`${baseId}-panel-${activeIndex}`}
          aria-labelledby={`${baseId}-tab-${activeIndex}`}
        >
          {panels[items[activeIndex].value]}
        </div>
      ) : null}
    </div>
  );
}

export function Progress({
  value,
  tone = 'ink',
  thin,
  large,
  label
}: {
  value: number;
  tone?: 'ink' | 'brand' | 'jade';
  thin?: boolean;
  large?: boolean;
  label?: string;
}) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const cls = [
    'dg-progress',
    tone !== 'ink' ? `dg-progress--${tone}` : '',
    thin ? 'dg-progress--thin' : '',
    large ? 'dg-progress--lg' : ''
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div
      className={cls}
      role="progressbar"
      aria-valuenow={Math.round(v)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || '进度'}
    >
      <div className="dg-progress__fill" style={{ width: `${v}%` }} />
    </div>
  );
}

export function EmptyState({
  icon = 'inbox',
  title,
  desc,
  action
}: {
  icon?: IconName;
  title: ReactNode;
  desc?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="dg-empty">
      <div className="dg-empty__art">
        <Icon name={icon} size={25} strokeWidth={1.6} />
      </div>
      <div className="dg-empty__title">{title}</div>
      {desc ? <div className="dg-empty__desc">{desc}</div> : null}
      {action ? <div className="dg-empty__action">{action}</div> : null}
    </div>
  );
}

export function ErrorPanel({
  title = '加载失败',
  desc,
  onRetry,
  action
}: {
  title?: ReactNode;
  desc?: ReactNode;
  onRetry?: () => void;
  action?: ReactNode;
}) {
  return (
    <div className="dg-error">
      <span className="dg-error__icon" aria-hidden="true">
        <Icon name="alert" size={18} />
      </span>
      <div className="stack-2 grow">
        <strong>{title}</strong>
        {desc ? <span className="t-sm ink2">{desc}</span> : null}
        {action ??
          (onRetry ? (
            <div>
              <Button size="sm" variant="secondary" icon="refresh" onClick={onRetry}>
                重试
              </Button>
            </div>
          ) : null)}
      </div>
    </div>
  );
}

export function Skeleton({ lines = 3, className = '' }: { lines?: number; className?: string }) {
  return (
    <div className={`stack-2 ${className}`} aria-hidden="true">
      <div className="dg-skel dg-skel--title" />
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="dg-skel dg-skel--line" style={{ width: `${92 - i * 9}%` }} />
      ))}
    </div>
  );
}

export function Verdict({
  label,
  children,
  tone = 'ink',
  sub,
  right
}: {
  label?: ReactNode;
  children: ReactNode;
  tone?: 'ink' | 'brand' | 'jade';
  sub?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className={`dg-verdict ${tone !== 'ink' ? `dg-verdict--${tone}` : ''}`}>
      <div className="row-between row-top wrap">
        <div className="grow">
          {label ? <div className="dg-verdict__label">{label}</div> : null}
          <div className="dg-verdict__main">{children}</div>
          {sub ? <div className="dg-verdict__sub">{sub}</div> : null}
        </div>
        {right}
      </div>
    </div>
  );
}

export function Steps({ steps, current }: { steps: string[]; current: number }) {
  return (
    <div className="dg-steps" aria-label="步骤">
      {steps.map((s, i) => (
        <span
          key={s}
          className="dg-step"
          data-state={i < current ? 'done' : i === current ? 'active' : 'idle'}
        >
          <span className="dg-step__num">
            {i < current ? <Icon name="check" size={11} strokeWidth={2.6} /> : i + 1}
          </span>
          {s}
          {i < steps.length - 1 ? <span className="dg-step__line" aria-hidden="true" /> : null}
        </span>
      ))}
    </div>
  );
}

export function SectionHead({
  eyebrow,
  title,
  desc,
  action,
  center
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  desc?: ReactNode;
  action?: ReactNode;
  center?: boolean;
}) {
  return (
    <div className={`section-head row-between wrap ${center ? 'center' : ''}`}>
      <div className="section-head__body stack-2">
        {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
        <h2 className="section-head__title">{title}</h2>
        {desc ? <p className="section-head__desc muted">{desc}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Stat({
  label,
  value,
  unit,
  hint,
  tone
}: {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  hint?: ReactNode;
  tone?: 'brand' | 'jade';
}) {
  return (
    <div className={`stack-1 dg-stat ${tone ? `dg-stat--${tone}` : ''}`}>
      <div className="t-xs muted">{label}</div>
      <div className="num dg-stat__num">
        {value}
        {unit ? <span className="dg-stat__unit">{unit}</span> : null}
      </div>
      {hint ? <div className="t-xs muted">{hint}</div> : null}
    </div>
  );
}

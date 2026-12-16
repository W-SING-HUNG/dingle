/**
 * UI Kit — 基础控件
 */
import {
  cloneElement,
  forwardRef,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes
} from 'react';
import { Icon, type IconName } from './Icon';
import { copyText } from '../lib/download';
import { toast } from '../lib/toast';

type Variant = 'primary' | 'secondary' | 'ghost' | 'quiet' | 'danger' | 'jade';
type Size = 'sm' | 'md' | 'lg';

export function Button({
  variant = 'secondary',
  size = 'md',
  block,
  loading,
  icon,
  iconRight,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  loading?: boolean;
  icon?: IconName;
  iconRight?: IconName;
}) {
  const cls = [
    'dg-btn',
    `dg-btn--${variant}`,
    size !== 'md' ? `dg-btn--${size}` : '',
    block ? 'dg-btn--block' : '',
    loading ? 'dg-btn--loading' : '',
    className
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button className={cls} aria-busy={loading || undefined} disabled={props.disabled || loading} {...props}>
      {icon ? <Icon name={icon} size={size === 'sm' ? 15 : 17} /> : null}
      {children}
      {iconRight ? <Icon name={iconRight} size={size === 'sm' ? 15 : 17} /> : null}
    </button>
  );
}

export function IconButton({
  name,
  label,
  size = 18,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { name: IconName; label: string; size?: number }) {
  return (
    <button className={`dg-iconbtn ${className}`} aria-label={label} title={label} {...props}>
      <Icon name={name} size={size} />
    </button>
  );
}

export function Field({
  label,
  hint,
  error,
  required,
  htmlFor,
  children,
  suffix,
  className = ''
}: {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  htmlFor?: string;
  children: ReactNode;
  suffix?: ReactNode;
  className?: string;
}) {
  const autoId = useId();
  const errId = `${autoId}-err`;
  const forId = htmlFor || autoId;
  const childProps = isValidElement(children) ? (children.props as Record<string, unknown>) : null;
  const childId = (childProps && typeof childProps.id === 'string' && childProps.id) || autoId;
  const body = isValidElement(children)
    ? cloneElement(children as ReactElement<Record<string, unknown>>, {
        id: childId,
        ...(error ? { 'aria-describedby': errId, 'aria-invalid': true } : {})
      })
    : children;
  return (
    <div className={`dg-field ${className}`}>
      {label ? (
        <label className="dg-label" htmlFor={forId}>
          {label}
          {required ? <span className="req">*</span> : null}
          {suffix ? <span className="grow" /> : null}
          {suffix}
        </label>
      ) : null}
      {body}
      {error ? (
        <span className="dg-err" id={errId} role="alert">
          <Icon name="alert" size={13} /> {error}
        </span>
      ) : hint ? (
        <span className="dg-hint">{hint}</span>
      ) : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className = '', ...props },
  ref
) {
  return <input ref={ref} className={`dg-input ${className}`} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className = '', ...props }, ref) {
    return <textarea ref={ref} className={`dg-textarea ${className}`} {...props} />;
  }
);

export function Select({
  className = '',
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  return (
    <select className={`dg-select ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
  disabled,
  id
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: ReactNode;
  disabled?: boolean;
  id?: string;
}) {
  const auto = useId();
  const inputId = id || auto;
  return (
    <label className="dg-check" htmlFor={inputId}>
      <input
        id={inputId}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className="dg-switch"
      onClick={() => onChange(!checked)}
    />
  );
}

export function RadioCard({
  active,
  onClick,
  icon,
  title,
  desc,
  disabled,
  children,
  badge
}: {
  active?: boolean;
  onClick?: () => void;
  icon?: IconName;
  title: ReactNode;
  desc?: ReactNode;
  disabled?: boolean;
  children?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <button
      type="button"
      className="dg-radiocard"
      data-active={active ? 'true' : 'false'}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
    >
      {icon ? (
        <span className="dg-radiocard__icon">
          <Icon name={icon} size={18} />
        </span>
      ) : null}
      <span className="grow">
        <span className="dg-radiocard__title">
          {title}
          {badge}
        </span>
        {desc ? <span className="dg-radiocard__desc">{desc}</span> : null}
        {children}
      </span>
    </button>
  );
}

export function Chip({
  active,
  onClick,
  children,
  icon
}: {
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
  icon?: IconName;
}) {
  if (!onClick) {
    return (
      <span className="dg-chip" data-active={active ? 'true' : 'false'}>
        {icon ? <Icon name={icon} size={13} /> : null}
        {children}
      </span>
    );
  }
  return (
    <button type="button" className="dg-chip" data-active={active ? 'true' : 'false'} onClick={onClick}>
      {icon ? <Icon name={icon} size={14} /> : null}
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  ariaLabel?: string;
}) {
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = options.length - 1;
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = index === last ? 0 : index + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = index === 0 ? last : index - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    if (next < 0) return;
    e.preventDefault();
    onChange(options[next].value);
    btnRefs.current[next]?.focus();
  };
  return (
    <div className="dg-segment" role="group" aria-label={ariaLabel}>
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            btnRefs.current[i] = el;
          }}
          type="button"
          tabIndex={value === o.value ? 0 : -1}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          onKeyDown={(e) => onKeyDown(e, i)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------- 弹窗 ---------------- */

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export function Modal({
  open,
  onClose,
  title,
  desc,
  children,
  footer,
  wide
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  desc?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    // 记录打开前焦点，关闭后归还
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const focusIn = () => {
      const node = dialogRef.current;
      if (!node) return;
      const first = node.querySelector<HTMLElement>(FOCUSABLE);
      (first || node).focus({ preventScroll: true });
    };
    const raf = window.requestAnimationFrame(focusIn);
    const onKey = (e: KeyboardEvent) => {
      const node = dialogRef.current;
      if (!node) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const focusables = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => !el.hasAttribute('disabled')
      );
      if (focusables.length === 0) {
        e.preventDefault();
        node.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement;
      if (e.shiftKey && (active === first || !node.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey, true);
      // 关闭后把焦点还给触发元素
      const prev = prevFocusRef.current;
      if (prev && typeof prev.focus === 'function') prev.focus({ preventScroll: true });
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="dg-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`dg-modal ${wide ? 'dg-modal--wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : '对话框'}
        tabIndex={-1}
      >
        <IconButton name="x" label="关闭" className="dg-modal__close" onClick={onClose} />
        {title ? <h4 className="dg-modal__title">{title}</h4> : null}
        {desc ? <p className="dg-modal__desc">{desc}</p> : null}
        <div className={title || desc ? 'stack-4' : ''} style={title || desc ? { marginTop: 16 } : undefined}>
          {children}
        </div>
        {footer ? (
          <div className="row row-2" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ---------------- 复制按钮 ---------------- */

export function CopyButton({
  text,
  label = '复制',
  doneLabel = '已复制',
  variant = 'quiet',
  size = 'sm',
  icon = 'copy'
}: {
  text: string;
  label?: string;
  doneLabel?: string;
  variant?: Variant;
  size?: Size;
  icon?: IconName;
}) {
  const [done, setDone] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    []
  );
  const textLabel = done ? doneLabel : label;
  return (
    <Button
      variant={variant}
      size={size}
      icon={done ? 'check' : icon}
      aria-label={textLabel}
      title={textLabel}
      onClick={async () => {
        const ok = await copyText(text);
        if (!ok) {
          toast.error('复制失败，请手动选择文本复制');
          return;
        }
        setDone(true);
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setDone(false), 1800);
      }}
    >
      {done ? doneLabel : label}
    </Button>
  );
}

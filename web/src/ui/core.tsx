/**
 * UI Kit — 基础控件
 */
import {
  Children,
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
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './Icon';
import { copyText } from '../lib/download';
import { toast } from '../lib/toast';

type Variant = 'primary' | 'secondary' | 'ghost' | 'quiet' | 'danger' | 'jade';
type Size = 'sm' | 'md' | 'lg';

export function Button({
  type = 'button',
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
    <button
      type={type}
      className={cls}
      aria-busy={loading || undefined}
      disabled={props.disabled || loading}
      {...props}
    >
      {icon ? <Icon name={icon} size={size === 'sm' ? 15 : 17} /> : null}
      {children}
      {iconRight ? <Icon name={iconRight} size={size === 'sm' ? 15 : 17} /> : null}
    </button>
  );
}

export function IconButton({
  type = 'button',
  name,
  label,
  size = 18,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { name: IconName; label: string; size?: number }) {
  return (
    <button type={type} className={`dg-iconbtn ${className}`} aria-label={label} title={label} {...props}>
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
  const hintId = `${autoId}-hint`;
  const childProps = isValidElement(children) ? (children.props as Record<string, unknown>) : null;
  const childId = (childProps && typeof childProps.id === 'string' && childProps.id) || autoId;
  const forId = htmlFor || childId;
  // 只有真正的表单控件（input/select/textarea/button 或封装控件）才承接
  // required / aria-invalid / aria-describedby；普通包装宿主元素不挂载控件 ARIA，
  // 否则会把 aria-required 落到 div 上触发 aria-allowed-attr 违例。
  const childType = isValidElement(children) ? children.type : null;
  const hostTag = typeof childType === 'string' ? childType : null;
  const isControl = !hostTag || ['input', 'select', 'textarea', 'button'].includes(hostTag);
  // 包装宿主（如带切换按钮的密码框、选项组）不承接控件 ARIA：
  // 把 id / required / aria-invalid / aria-describedby 递归落到内部第一个表单控件及所有表单控件上，
  // 使 label 关联、错误播报与「聚焦首个 aria-invalid」在包装场景同样生效。
  const ariaAttrs = (existing?: unknown): Record<string, unknown> => {
    const merged = [
      error ? errId : null,
      hint ? hintId : null,
      typeof existing === 'string' ? existing : null
    ]
      .filter(Boolean)
      .join(' ');
    return {
      ...(required ? { 'aria-required': true, required: true } : {}),
      ...(error ? { 'aria-invalid': true } : {}),
      ...(merged ? { 'aria-describedby': merged } : {})
    };
  };
  const injectControlAria = (node: ReactNode, idState: { assigned: boolean }): ReactNode => {
    if (!isValidElement(node)) return node;
    const el = node as ReactElement<Record<string, unknown>>;
    const props = el.props as Record<string, unknown>;
    const type = el.type;
    const isNativeControl = typeof type === 'string' && ['input', 'select', 'textarea'].includes(type);
    if (isNativeControl || type === Input || type === Textarea || type === Select) {
      const extra: Record<string, unknown> = { ...ariaAttrs(props['aria-describedby']) };
      if (!idState.assigned && !props.id) {
        extra.id = childId;
        idState.assigned = true;
      } else if (typeof props.id === 'string' && props.id) {
        idState.assigned = true;
      }
      return cloneElement(el, extra);
    }
    if (typeof type === 'string' && props.children !== undefined) {
      return cloneElement(
        el,
        {},
        Children.map(props.children as ReactNode, (c) => injectControlAria(c, idState))
      );
    }
    return el;
  };
  const body = isValidElement(children)
    ? isControl
      ? cloneElement(children as ReactElement<Record<string, unknown>>, {
          id: childId,
          ...ariaAttrs(childProps?.['aria-describedby'])
        })
      : cloneElement(
          children as ReactElement<Record<string, unknown>>,
          {},
          Children.map((children.props as { children?: ReactNode }).children, (c) =>
            injectControlAria(c, { assigned: false })
          )
        )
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
        <span className="dg-hint" id={hintId}>
          {hint}
        </span>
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
  badge,
  mode = 'toggle',
  checked,
  tabIndex,
  onKeyDown
}: {
  active?: boolean;
  onClick?: () => void;
  icon?: IconName;
  title: ReactNode;
  desc?: ReactNode;
  disabled?: boolean;
  children?: ReactNode;
  badge?: ReactNode;
  /** toggle 为开关按钮（aria-pressed）；radio 为单选卡片（role=radio、aria-checked） */
  mode?: 'toggle' | 'radio';
  checked?: boolean;
  tabIndex?: number;
  onKeyDown?: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const radio = mode === 'radio';
  return (
    <button
      type="button"
      className="dg-radiocard"
      data-active={active ? 'true' : 'false'}
      onClick={onClick}
      disabled={disabled}
      role={radio ? 'radio' : undefined}
      aria-checked={radio ? Boolean(checked) : undefined}
      aria-pressed={radio ? undefined : active}
      tabIndex={tabIndex}
      onKeyDown={onKeyDown}
    >
      <span className="dg-radiocard__mark" aria-hidden="true" />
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
    <button
      type="button"
      className="dg-chip"
      data-active={active ? 'true' : 'false'}
      aria-pressed={Boolean(active)}
      onClick={onClick}
    >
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

// body 滚动锁引用计数：多层弹窗同时存在时，全部关闭后才恢复滚动
let scrollLockCount = 0;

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
  const titleId = useId();
  // onClose 多为调用方内联箭头函数；用 ref 保存最新回调，避免父组件重渲染导致副作用重跑、
  // 背景 inert 反复开关与焦点被抢回弹窗首项。ref 同步放在 effect 中，避免渲染期写 ref。
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    // 记录打开前焦点，关闭后归还
    prevFocusRef.current = document.activeElement as HTMLElement | null;

    // 背景隔离：弹层之外的 body 子节点置 inert，关闭后恢复
    const overlay = dialogRef.current?.closest<HTMLElement>('.dg-overlay') ?? null;
    const bgNodes = Array.from(document.body.children).filter(
      (el) => el !== overlay && !overlay?.contains(el)
    );
    bgNodes.forEach((el) => {
      el.setAttribute('inert', '');
      el.setAttribute('aria-hidden', 'true');
    });

    scrollLockCount += 1;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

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
        onCloseRef.current();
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
      bgNodes.forEach((el) => {
        el.removeAttribute('inert');
        el.removeAttribute('aria-hidden');
      });
      scrollLockCount -= 1;
      if (scrollLockCount <= 0) {
        scrollLockCount = 0;
        document.body.style.overflow = prevOverflow;
      }
      // 关闭后把焦点还给触发元素
      const prev = prevFocusRef.current;
      if (prev && typeof prev.focus === 'function') prev.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    /* 背景遮罩为纯视觉层：点击遮罩关闭由内部弹窗的关闭按钮与 Esc 键承担，
       遮罩本身不提供键盘操作，故不补交互角色与 Tab 序列。 */
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className="dg-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`dg-modal ${wide ? 'dg-modal--wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : '对话框'}
        tabIndex={-1}
      >
        <div className="dg-modal__header">
          <IconButton name="x" label="关闭" className="dg-modal__close" onClick={onClose} />
          {title ? (
            <h4 id={titleId} className="dg-modal__title">
              {title}
            </h4>
          ) : null}
          {desc ? <p className="dg-modal__desc">{desc}</p> : null}
        </div>
        <div className="dg-modal__body">{children}</div>
        {footer ? <div className="dg-modal__footer">{footer}</div> : null}
      </div>
    </div>,
    document.body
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

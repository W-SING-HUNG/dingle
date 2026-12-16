/**
 * 全局轻提示：模块级事件 + 一个常驻 live 区 Host 组件。
 */
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../ui/Icon';

export type ToastKind = 'info' | 'success' | 'error';
type ToastItem = { id: number; kind: ToastKind; message: string };

const MAX_VISIBLE = 3;
const TOAST_MS = 3400;

let seq = 0;
const listeners = new Set<(t: ToastItem) => void>();

function emit(kind: ToastKind, message: string) {
  const item = { id: (seq += 1), kind, message: String(message || '').slice(0, 160) };
  listeners.forEach((fn) => fn(item));
}

export const toast = {
  show: (message: string) => emit('info', message),
  info: (message: string) => emit('info', message),
  success: (message: string) => emit('success', message),
  error: (message: string) => emit('error', message)
};

export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const onToast = (item: ToastItem) => {
      setItems((prev) => [...prev.slice(-(MAX_VISIBLE - 1)), item]);
      const timer = window.setTimeout(() => {
        setItems((prev) => prev.filter((t) => t.id !== item.id));
      }, TOAST_MS);
      timers.current.push(timer);
    };
    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = [];
    };
  }, []);

  return (
    <div className="dg-toasts" aria-live="polite" aria-atomic="false">
      {items.map((t) => (
        <div
          key={t.id}
          className={`dg-toast dg-toast--${t.kind}`}
          role={t.kind === 'error' ? 'alert' : 'status'}
        >
          <Icon
            name={t.kind === 'error' ? 'alert' : t.kind === 'success' ? 'check-circle' : 'info'}
            size={16}
          />
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}

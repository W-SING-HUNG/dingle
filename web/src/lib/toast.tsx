/**
 * 全局轻提示：模块级订阅 + 常驻 live 区宿主组件。
 */
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../ui/Icon';

export type ToastKind = 'info' | 'success' | 'error';
type ToastItem = { id: number; kind: ToastKind; message: string };

const MAX_VISIBLE = 3;
const TOAST_MS = 3400;

let seq = 0;
const listeners = new Set<(item: ToastItem) => void>();

function emit(kind: ToastKind, message: string) {
  const item = { id: (seq += 1), kind, message: String(message || '').slice(0, 160) };
  listeners.forEach((fn) => fn(item));
}

/** 弹出一条轻提示，message 截断至 160 字 */
export const toast = {
  show: (message: string) => emit('info', message),
  info: (message: string) => emit('info', message),
  success: (message: string) => emit('success', message),
  error: (message: string) => emit('error', message)
};

/** 轻提示宿主：订阅模块级提示，按固定时长自动收起，卸载时清理全部定时器 */
export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<number, number>());

  useEffect(() => {
    const timersMap = timers.current;
    const onToast = (item: ToastItem) => {
      setItems((prev) => [...prev.slice(-(MAX_VISIBLE - 1)), item]);
      const timer = window.setTimeout(() => {
        timersMap.delete(item.id);
        setItems((prev) => prev.filter((t) => t.id !== item.id));
      }, TOAST_MS);
      timersMap.set(item.id, timer);
    };
    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
      timersMap.forEach((t) => window.clearTimeout(t));
      timersMap.clear();
    };
  }, []);

  return (
    <div className="dg-toasts" aria-live="polite" aria-atomic="true">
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

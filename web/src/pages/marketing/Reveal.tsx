/**
 * 滚动进入淡入包装：IntersectionObserver 触发一次。
 * 兜底：不支持观察器、用户开启减少动效、或超时仍未交叉时，直接进入可见态，
 * 避免长图 / 爬虫 / 慢滚场景下中段内容保持 opacity:0 而整片空白。
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

const prefersReducedMotion =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 安全超时：未被观察器交叉时，到时强制显示 */
const SHOW_TIMEOUT = 900;

export function Reveal({
  children,
  className = '',
  delay = 0
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(prefersReducedMotion);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion || typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return;
    }

    const show = () => {
      setShown(true);
      window.clearTimeout(timer);
      io.disconnect();
    };

    const timer = window.setTimeout(show, SHOW_TIMEOUT);
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) show();
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -8% 0px' }
    );
    io.observe(el);

    return () => {
      window.clearTimeout(timer);
      io.disconnect();
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`md-reveal ${shown ? 'md-reveal--on' : ''} ${className}`}
      style={{ transitionDelay: shown ? `${delay}ms` : '0ms' }}
    >
      {children}
    </div>
  );
}

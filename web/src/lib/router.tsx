/**
 * 极简前端路由：History API + 订阅。
 */
import { useCallback, useEffect, useMemo, useState } from 'react';

const EVT = 'dingle:route';

/**
 * SPA 跳转：写入 History 并广播路由变更事件；默认滚回页面顶部。
 * @param {string} to 目标路径（含查询串）
 * @param {{ replace?: boolean, scroll?: boolean }} [opts] replace 为 true 时替换当前历史记录，scroll 为 false 时不滚动
 */
export function navigate(to: string, { replace = false, scroll = true } = {}) {
  if (typeof window === 'undefined') return;
  const current = window.location.pathname + window.location.search;
  if (to === current) return;
  if (replace) window.history.replaceState({}, '', to);
  else window.history.pushState({}, '', to);
  window.dispatchEvent(new Event(EVT));
  if (scroll) window.scrollTo({ top: 0, behavior: 'auto' });
}

/**
 * 订阅当前地址栏状态，返回 pathname / search / query 及 navigate。
 * @returns {{ pathname: string, search: string, query: Record<string, string>, navigate: typeof navigate }} 当前路由状态
 */
export function useLocation() {
  const [loc, setLoc] = useState(() => ({
    pathname: window.location.pathname,
    search: window.location.search
  }));

  useEffect(() => {
    const update = () => setLoc({ pathname: window.location.pathname, search: window.location.search });
    window.addEventListener('popstate', update);
    window.addEventListener(EVT, update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener(EVT, update);
    };
  }, []);

  return useMemo(() => {
    const params = new URLSearchParams(loc.search);
    return {
      pathname: loc.pathname,
      search: loc.search,
      query: Object.fromEntries(params.entries()),
      navigate
    };
  }, [loc.pathname, loc.search]);
}

/** 匹配 /d/:id 这类模式 */
export function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const p = pattern.replace(/\/$/, '');
  const parts = p.split('/');
  const segs = pathname.replace(/\/$/, '').split('/');
  if (parts.length !== segs.length) return null;
  const out: Record<string, string> = {};
  for (let i = 0; i < parts.length; i += 1) {
    if (parts[i].startsWith(':')) {
      if (!segs[i]) return null;
      out[parts[i].slice(1)] = decodeURIComponent(segs[i]);
    } else if (parts[i] !== segs[i]) {
      return null;
    }
  }
  return out;
}

/**
 * 站内链接：左键无修饰键点击时拦截默认跳转，改用 SPA navigate；外部链接与新窗口手势按原生行为处理。
 */
export function Link({
  href,
  children,
  className,
  onClick,
  replace,
  ...rest
}: {
  href: string;
  children?: React.ReactNode;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
  replace?: boolean;
} & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'className' | 'onClick'>) {
  const handle = useCallback(
    (e: React.MouseEvent) => {
      onClick?.(e);
      if (e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      navigate(href, { replace });
    },
    [href, onClick, replace]
  );
  return (
    <a href={href} className={className} onClick={handle} {...rest}>
      {children}
    </a>
  );
}

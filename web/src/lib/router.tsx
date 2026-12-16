/**
 * 极简前端路由：History API + 订阅。
 */
import { useCallback, useEffect, useMemo, useState } from 'react';

const EVT = 'dingle:route';

export function navigate(to: string, { replace = false, scroll = true } = {}) {
  if (typeof window === 'undefined') return;
  const current = window.location.pathname + window.location.search;
  if (to === current) return;
  if (replace) window.history.replaceState({}, '', to);
  else window.history.pushState({}, '', to);
  window.dispatchEvent(new Event(EVT));
  if (scroll) window.scrollTo({ top: 0, behavior: 'auto' });
}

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

/**
 * 通用 hooks。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { countdownText } from './format';
import { errorText, isAbortError } from './api';
import { toast } from './toast';

/** 倒计时 tick 自增回绕上限，避免长运行场景下计数器持续增长 */
const TICK_WRAP = 1_000_000;

/**
 * 异步数据加载：返回 data / error / loading 与 reload；
 * enabled 为 false 时不发起请求；调用方主动取消（AbortError）不记入 error。
 */
export function useAsync<T>(fn: () => Promise<T>, deps: readonly unknown[] = [], { enabled = true } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [tick, setTick] = useState(0);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fn()
      .then((res) => {
        if (cancelled || !alive.current) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (cancelled || !alive.current) return;
        if (isAbortError(err)) return;
        setError(err);
      })
      .finally(() => {
        if (cancelled || !alive.current) return;
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, enabled]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload, setData };
}

/**
 * 截止时间倒计时：每秒刷新一次剩余文案；无截止时间或时间无法解析时返回 expired=false。
 * expired 仅在存在明确截止时间且已过期（或时间无法解析）时为 true。
 */
export function useCountdown(target?: string | null) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!target) return;
    const end = new Date(target).getTime();
    // 已过期或不合法时间无需继续每秒触发重渲染
    if (Number.isNaN(end) || end <= Date.now()) return;
    const timer = window.setInterval(() => setTick((n) => (n + 1) % TICK_WRAP), 1000);
    return () => window.clearInterval(timer);
  }, [target]);
  const text = countdownText(target);
  return { text, expired: Boolean(target) && text === null };
}

/** 设置文档标题；传入空值时不修改当前标题 */
export function useDocTitle(title?: string) {
  useEffect(() => {
    if (title) document.title = `${title} · 定了 Dingle`;
  }, [title]);
}

/** 订阅 CSS 媒体查询结果，query 变化时重新匹配 */
export function useMediaQuery(query: string) {
  const [match, setMatch] = useState(() =>
    typeof window === 'undefined' ? false : window.matchMedia(query).matches
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatch(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return match;
}

/** 点击元素外部时触发回调；返回绑定到目标元素的 ref */
export function useClickOutside<T extends HTMLElement>(onOutside: () => void) {
  const ref = useRef<T | null>(null);
  const handlerRef = useRef(onOutside);
  useEffect(() => {
    handlerRef.current = onOutside;
  }, [onOutside]);
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) handlerRef.current();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);
  return ref;
}

/**
 * 异步动作：pending 驱动 UI，in-flight 用 ref 锁避免快速双击穿透。
 * 未提供 onError 时默认 toast 报错；调用方主动取消（AbortError）不提示。
 */
export function useAction<Args extends unknown[], R>(
  fn: (...args: Args) => Promise<R>,
  { onSuccess, onError }: { onSuccess?: (r: R) => void; onError?: (e: Error) => void } = {}
) {
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const alive = useRef(true);
  const fnRef = useRef(fn);
  const okRef = useRef(onSuccess);
  const errRef = useRef(onError);

  useEffect(() => {
    fnRef.current = fn;
    okRef.current = onSuccess;
    errRef.current = onError;
  }, [fn, onSuccess, onError]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = useCallback(async (...args: Args) => {
    if (inFlight.current) return undefined;
    inFlight.current = true;
    setPending(true);
    try {
      const res = await fnRef.current(...args);
      if (alive.current) okRef.current?.(res);
      return res;
    } catch (err) {
      if (isAbortError(err)) return undefined;
      const error = err instanceof Error ? err : new Error(String(err));
      if (errRef.current) errRef.current(error);
      else toast.error(errorText(error));
      return undefined;
    } finally {
      inFlight.current = false;
      if (alive.current) setPending(false);
    }
  }, []);
  return { run, pending };
}

/** 订阅浏览器在线状态变化 */
export function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

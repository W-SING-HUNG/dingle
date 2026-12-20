/**
 * 决策详情数据层：拉取、SSE 订阅（退避重连 / 页面隐藏暂停 / 卸载清理）、状态复位。
 * - 切换 :id 时先清空上一条决策，避免数据闪现；
 * - 所有请求带 AbortController，卸载或切换后丢弃结果；
 * - SSE 断线进入 offline 态，按指数退避重连，页面隐藏时不重连，可见后立即恢复；
 * - closed 事件后的回读同样受卸载守卫保护。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, isAbortError } from '../../lib/api';
import type { DecisionDTO, Result } from './types';

export type LiveStatus = 'live' | 'offline';

type LiveCounts = Partial<Pick<DecisionDTO, 'participantCount' | 'votedCount' | 'participationPct'>>;

// 指数退避重连：最多重试 5 次，基准间隔 1s，间隔封顶 15s。
const MAX_RETRY = 5;
const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 15000;

/** 解析 SSE 文本帧；非 JSON 帧返回 null，由调用方跳过该帧。 */
function safeParseFrame(data: string): unknown | null {
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

export function useDecision(id: string | undefined) {
  const [decision, setDecision] = useState<DecisionDTO | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [liveStatus, setLiveStatus] = useState<LiveStatus>('live');

  const aliveRef = useRef(true);
  const esRef = useRef<EventSource | null>(null);
  const retryRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const closedRef = useRef(false);
  const fetchCtrlRef = useRef<AbortController | null>(null);
  const connectRef = useRef<() => void>(() => {});

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  /* ------------------------------ 拉取 ------------------------------ */

  const fetchOnce = useCallback(
    async (signal?: AbortSignal) => {
      if (!id) {
        setDecision(null);
        setResult(null);
        setLoading(false);
        return;
      }
      setDecision(null);
      setResult(null);
      setError(null);
      setLoading(true);
      try {
        const res = await api.get<{ decision: DecisionDTO }>(`/api/decisions/${id}`, { signal });
        if (signal?.aborted || !aliveRef.current) return;
        setDecision(res.decision);
        setResult(res.decision.result);
      } catch (err) {
        if (isAbortError(err) || signal?.aborted || !aliveRef.current) return;
        setError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        if (!signal?.aborted && aliveRef.current) setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    const ctrl = new AbortController();
    fetchCtrlRef.current = ctrl;
    closedRef.current = false;
    void fetchOnce(ctrl.signal);
    return () => {
      ctrl.abort();
      fetchCtrlRef.current = null;
    };
  }, [fetchOnce]);

  const reload = useCallback(() => {
    const ctrl = new AbortController();
    fetchCtrlRef.current = ctrl;
    void fetchOnce(ctrl.signal);
  }, [fetchOnce]);

  /* ------------------------------ SSE ------------------------------ */

  useEffect(() => {
    if (!id) return;
    closedRef.current = false;
    retryRef.current = 0;

    const applyCounts = (c: LiveCounts) => setDecision((d) => (d && d.id === id ? { ...d, ...c } : d));

    const onSnap = (e: MessageEvent) => {
      const data = safeParseFrame(e.data);
      if (!data) return;
      setLiveStatus('live');
      applyCounts(data as LiveCounts);
    };
    const onBallot = (e: MessageEvent) => {
      const data = safeParseFrame(e.data);
      if (!data) return;
      setLiveStatus('live');
      const counts = data as LiveCounts & { result?: Result | null };
      applyCounts(counts);
      if (counts.result) setResult(counts.result);
    };
    const onParticipant = (e: MessageEvent) => {
      const data = safeParseFrame(e.data);
      if (!data) return;
      setLiveStatus('live');
      applyCounts(data as LiveCounts);
    };
    const onClosed = async (e: MessageEvent) => {
      const data = safeParseFrame(e.data) as { result?: Result | null } | null;
      if (!data) return;
      if (data.result) setResult(data.result);
      const ctrl = new AbortController();
      fetchCtrlRef.current = ctrl;
      try {
        const fresh = await api.get<{ decision: DecisionDTO }>(`/api/decisions/${id}`, {
          signal: ctrl.signal
        });
        if (ctrl.signal.aborted || !aliveRef.current) return;
        setDecision(fresh.decision);
        setResult(fresh.decision.result);
      } catch (err) {
        if (isAbortError(err) || !aliveRef.current) return;
        setLiveStatus('offline');
      }
    };

    const scheduleReconnect = () => {
      if (closedRef.current || timerRef.current != null) return;
      retryRef.current = Math.min(retryRef.current + 1, MAX_RETRY);
      const delay = Math.min(BASE_DELAY_MS * 2 ** (retryRef.current - 1), MAX_DELAY_MS);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        connectRef.current();
      }, delay);
    };

    const connect = () => {
      if (closedRef.current || document.hidden) return;
      esRef.current?.close();
      const es = new EventSource(`/api/decisions/${id}/stream`);
      esRef.current = es;
      es.addEventListener('snapshot', onSnap);
      es.addEventListener('ballot', onBallot);
      es.addEventListener('participant', onParticipant);
      es.addEventListener('closed', onClosed);
      es.onerror = () => {
        setLiveStatus('offline');
        scheduleReconnect();
      };
    };
    connectRef.current = connect;

    const onVisibility = () => {
      if (document.hidden) {
        esRef.current?.close();
        esRef.current = null;
      } else {
        retryRef.current = 0;
        connect();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    connect();

    return () => {
      closedRef.current = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (timerRef.current != null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      esRef.current?.close();
      esRef.current = null;
      fetchCtrlRef.current?.abort();
    };
  }, [id]);

  /** 手动重连：退避计数归零，立即重建连接。 */
  const reconnect = useCallback(() => {
    if (closedRef.current) return;
    retryRef.current = 0;
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    connectRef.current();
  }, []);

  return {
    decision,
    result,
    setDecision,
    setResult,
    loading,
    error,
    liveStatus,
    reconnect,
    reload
  };
}

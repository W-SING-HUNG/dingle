/**
 * 会话上下文：当前用户 / 游客 / 刷新。
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError } from './api';

export type User = {
  id: string;
  email?: string;
  name: string;
  avatar: string;
  plan: string;
  createdAt?: string;
};

type Guest = { key: string; name: string | null };

type SessionValue = {
  user: User | null;
  guest: Guest | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setUser: (u: User | null) => void;
  logout: () => Promise<void>;
  requireLogin: (next?: string) => boolean;
};

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [guest, setGuest] = useState<Guest | null>(null);
  const [loading, setLoading] = useState(true);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const res = await api.get<{ user: User | null; guest: Guest | null }>('/api/auth/me');
      if (!mounted.current) return;
      setUser(res.user);
      setGuest(res.guest);
    } catch (err) {
      if (!mounted.current) return;
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
      }
      // 网络抖动 / 5xx 时保留现有会话状态，避免把已登录用户瞬间渲染成访客
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    refresh();
    return () => {
      mounted.current = false;
    };
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      await api.post('/api/auth/logout');
    } catch {
      /* 忽略：本地状态仍需清空 */
    }
    setUser(null);
  }, []);

  const requireLogin = useCallback(
    (next?: string) => {
      if (user) return true;
      const target = next || window.location.pathname + window.location.search;
      window.location.href = `/login?next=${encodeURIComponent(target)}`;
      return false;
    },
    [user]
  );

  const value = useMemo(
    () => ({ user, guest, loading, refresh, setUser, logout, requireLogin }),
    [user, guest, loading, refresh, logout, requireLogin]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession 必须在 SessionProvider 内使用');
  return ctx;
}

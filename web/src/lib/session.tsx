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
};

const SessionContext = createContext<SessionValue | null>(null);

/**
 * 会话上下文提供方：挂载时拉取 /api/auth/me，向子树提供 user / guest / loading / refresh / setUser / logout。
 * @param {{ children: React.ReactNode }} props 子节点
 */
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
    setGuest(null);
  }, []);

  const value = useMemo(
    () => ({ user, guest, loading, refresh, setUser, logout }),
    [user, guest, loading, refresh, logout]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/**
 * 读取会话上下文；必须在 SessionProvider 内调用。
 * @returns {SessionValue} 当前用户、游客身份与刷新 / 登出方法
 */
export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession 必须在 SessionProvider 内使用');
  return ctx;
}

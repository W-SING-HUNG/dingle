/**
 * 主题：light / dark / auto，持久化到 localStorage。
 */
import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark' | 'auto';
const KEY = 'dingle:theme';

/** 读取持久化的主题模式；缺失或非法值回退为 auto */
export function getThemeMode(): ThemeMode {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'light' || v === 'dark' || v === 'auto') return v;
  } catch {
    /* 忽略 */
  }
  return 'auto';
}

function systemDark() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

/** 按模式切换根节点 data-theme，并同步 theme-color 元信息 */
export function applyTheme(mode: ThemeMode = getThemeMode()) {
  const dark = mode === 'dark' || (mode === 'auto' && systemDark());
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#131110' : '#F7F5F0');
}

let systemMq: MediaQueryList | null = null;
let onSystemChange: (() => void) | null = null;

/** 初始化主题，并订阅系统配色变化；返回的函数用于注销监听 */
export function initTheme(): () => void {
  applyTheme();
  systemMq = window.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
  onSystemChange = () => {
    if (getThemeMode() === 'auto') applyTheme('auto');
  };
  const handler = onSystemChange;
  systemMq?.addEventListener?.('change', handler);
  return () => {
    if (handler) systemMq?.removeEventListener('change', handler);
    systemMq = null;
    onSystemChange = null;
  };
}

/** 主题模式状态：切换时写入 localStorage 并应用到页面 */
export function useTheme() {
  const [mode, setMode] = useState<ThemeMode>(getThemeMode);
  useEffect(() => {
    applyTheme(mode);
    try {
      localStorage.setItem(KEY, mode);
    } catch {
      /* 忽略 */
    }
  }, [mode]);
  const toggle = useCallback(() => {
    setMode((prev) => (prev === 'dark' ? 'light' : prev === 'light' ? 'auto' : 'dark'));
  }, []);
  return { mode, setMode, toggle };
}

export const THEME_LABEL: Record<ThemeMode, string> = {
  light: '浅色',
  dark: '深色',
  auto: '跟随系统'
};

/**
 * 主题：light / dark / auto，持久化到 localStorage。
 */
import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark' | 'auto';
const KEY = 'dingle:theme';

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

export function applyTheme(mode: ThemeMode = getThemeMode()) {
  const dark = mode === 'dark' || (mode === 'auto' && systemDark());
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#141110' : '#faf7f2');
}

export function initTheme() {
  applyTheme();
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (getThemeMode() === 'auto') applyTheme('auto');
  });
}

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

// LANGSTORE.TS — Shared trilingual language store synced between left 3D Digital Twin & right AI Agent Drawer.
import { useSyncExternalStore } from 'react';
import type { Lang } from './i18n.ts';

const STORAGE_KEY = 'arbiter_lang';

function readInitial(): Lang {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'en' || v === 'zh' || v === 'vi') return v;
  } catch {
    /* ignore storage errors */
  }
  return 'en';
}

let currentLang: Lang = readInitial();
const listeners = new Set<() => void>();

export function getLang(): Lang {
  return currentLang;
}

export function setLang(next: Lang): void {
  if (next === currentLang) return;
  currentLang = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* ignore */
  }
  listeners.forEach((fn) => fn());
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getLang,
    getLang,
  );
}

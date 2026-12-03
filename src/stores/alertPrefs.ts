import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AlertCategory, AlertPrefs } from '../domain/alerts';

export type AlertsHomeMode = 'mine' | 'all' | 'off';

interface AlertPrefsState extends AlertPrefs {
  homeMode: AlertsHomeMode;
  hide: (id: string) => void;
  unhide: (id: string) => void;
  unhideAll: () => void;
  toggleCategory: (c: AlertCategory) => void;
  set: (p: Partial<AlertPrefs & { homeMode: AlertsHomeMode }>) => void;
}

export const useAlertPrefs = create<AlertPrefsState>()(
  persist(
    (set) => ({
      hidden: [],
      hideResolved: true,
      maxAgeDays: 90,
      hiddenCategories: [],
      homeMode: 'mine',
      hide: (id) => set((s) => ({ hidden: s.hidden.includes(id) ? s.hidden : [...s.hidden, id].slice(-300) })),
      unhide: (id) => set((s) => ({ hidden: s.hidden.filter((x) => x !== id) })),
      unhideAll: () => set({ hidden: [] }),
      toggleCategory: (c) =>
        set((s) => ({ hiddenCategories: s.hiddenCategories.includes(c) ? s.hiddenCategories.filter((x) => x !== c) : [...s.hiddenCategories, c] })),
      set: (p) => set(p),
    }),
    { name: 'stcp-alert-prefs' },
  ),
);

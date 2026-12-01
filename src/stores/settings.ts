import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'auto' | 'light' | 'dark';

interface SettingsState {
  theme: Theme;
  nearbyRadius: number; // metros
  showAllBuses: boolean;
  setTheme: (t: Theme) => void;
  setNearbyRadius: (r: number) => void;
  setShowAllBuses: (v: boolean) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'auto',
      nearbyRadius: 500,
      showAllBuses: false,
      setTheme: (theme) => set({ theme }),
      setNearbyRadius: (nearbyRadius) => set({ nearbyRadius }),
      setShowAllBuses: (showAllBuses) => set({ showAllBuses }),
    }),
    { name: 'stcp-settings' },
  ),
);

const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

export function resolvedTheme(t: Theme): 'light' | 'dark' {
  if (t === 'auto') return media?.matches ? 'dark' : 'light';
  return t;
}

/** Sincroniza o atributo data-theme com as definições e com o sistema. */
export function initThemeSync() {
  const apply = () => {
    const t = resolvedTheme(useSettings.getState().theme);
    document.documentElement.dataset.theme = t;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0b0d12' : '#f3f4f7');
  };
  apply();
  useSettings.subscribe(apply);
  media?.addEventListener('change', apply);
}

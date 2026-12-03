import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'auto' | 'light' | 'dark';
export type Accent = 'stcp' | 'blue' | 'green' | 'purple' | 'orange' | 'pink';
export type TextSize = 'sm' | 'md' | 'lg' | 'xl';
export type TimeFormat = 'relative' | 'clock';
export type StartScreen = 'nearby' | 'favorites' | 'map';

export interface SettingsData {
  theme: Theme;
  accent: Accent;
  textSize: TextSize;
  highContrast: boolean;
  timeFormat: TimeFormat;
  startScreen: StartScreen;
  /** segundos entre actualizações do tempo real */
  refreshSec: number;
  hideNight: boolean;
  showStopsOnMap: boolean;
  showMetro: boolean;
  nearbyRadius: number; // metros
  showAllBuses: boolean;
  /** linhas visíveis no mapa ao vivo (vazio = todas) */
  mapLines: string[];
  /** paragem: lista cronológica ou agrupada por linha */
  stopView: 'list' | 'grouped';
}

interface SettingsState extends SettingsData {
  set: (p: Partial<SettingsData>) => void;
  setTheme: (t: Theme) => void;
  setNearbyRadius: (r: number) => void;
  setShowAllBuses: (v: boolean) => void;
  toggleMapLine: (id: string) => void;
  reset: () => void;
}

export const DEFAULT_SETTINGS: SettingsData = {
  theme: 'auto',
  accent: 'stcp',
  textSize: 'md',
  highContrast: false,
  timeFormat: 'relative',
  startScreen: 'nearby',
  refreshSec: 20,
  hideNight: false,
  showStopsOnMap: true,
  showMetro: false,
  nearbyRadius: 500,
  showAllBuses: false,
  mapLines: [],
  stopView: 'list',
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      set: (p) => set(p),
      setTheme: (theme) => set({ theme }),
      setNearbyRadius: (nearbyRadius) => set({ nearbyRadius }),
      setShowAllBuses: (showAllBuses) => set({ showAllBuses }),
      toggleMapLine: (id) => set((s) => ({ mapLines: s.mapLines.includes(id) ? s.mapLines.filter((x) => x !== id) : [...s.mapLines, id] })),
      reset: () => set(DEFAULT_SETTINGS),
    }),
    {
      name: 'stcp-settings',
      version: 2,
      migrate: (s, v) => {
        const old = (s ?? {}) as Partial<SettingsData>;
        // v2: autocarros e metro passam a ser camadas independentes
        if (v < 2) old.showMetro = !!old.showAllBuses && old.showMetro !== false;
        return { ...DEFAULT_SETTINGS, ...old };
      },
    },
  ),
);

export const ACCENTS: Record<Accent, { label: string; light: string; dark: string }> = {
  stcp: { label: 'STCP', light: '#e73324', dark: '#ff4a3a' },
  blue: { label: 'Azul', light: '#2563eb', dark: '#60a5fa' },
  green: { label: 'Verde', light: '#059669', dark: '#34d399' },
  purple: { label: 'Roxo', light: '#7c3aed', dark: '#a78bfa' },
  orange: { label: 'Laranja', light: '#ea580c', dark: '#fb923c' },
  pink: { label: 'Rosa', light: '#db2777', dark: '#f472b6' },
};

const TEXT_SCALE: Record<TextSize, number> = { sm: 0.92, md: 1, lg: 1.1, xl: 1.22 };

const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

export function resolvedTheme(t: Theme): 'light' | 'dark' {
  if (t === 'auto') return media?.matches ? 'dark' : 'light';
  return t;
}

/** Aplica tema, cor de destaque, tamanho do texto e contraste ao documento. */
export function initThemeSync() {
  const apply = () => {
    const s = useSettings.getState();
    const t = resolvedTheme(s.theme);
    const root = document.documentElement;
    root.dataset.theme = t;
    root.dataset.contrast = s.highContrast ? 'high' : 'normal';
    const accent = ACCENTS[s.accent] ?? ACCENTS.stcp;
    const color = t === 'dark' ? accent.dark : accent.light;
    root.style.setProperty('--accent', color);
    root.style.setProperty('--accent-soft', `color-mix(in srgb, ${color} 13%, transparent)`);
    root.style.setProperty('--ui-scale', String(TEXT_SCALE[s.textSize] ?? 1));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0b0d12' : '#f3f4f7');
  };
  apply();
  useSettings.subscribe(apply);
  media?.addEventListener('change', apply);
}

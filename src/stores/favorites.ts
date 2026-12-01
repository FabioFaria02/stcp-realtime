import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface FavoritesState {
  stops: string[];
  lines: string[];
  /** nomes personalizados das paragens favoritas ("Paragem de casa") */
  names: Record<string, string>;
  rename: (id: string, name: string) => void;
  toggleStop: (id: string) => void;
  toggleLine: (id: string) => void;
  moveStop: (id: string, delta: number) => void;
}

/** Migra os favoritos da versão antiga da app (localStorage "stcp_favorites"). */
function legacyStops(): string[] {
  try {
    const raw = localStorage.getItem('stcp_favorites');
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const toggle = (arr: string[], id: string) => (arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);

export const useFavorites = create<FavoritesState>()(
  persist(
    (set) => ({
      stops: legacyStops(),
      lines: [],
      names: {},
      rename: (id, name) =>
        set((s) => {
          const names = { ...s.names };
          if (name.trim()) names[id] = name.trim();
          else delete names[id];
          return { names };
        }),
      toggleStop: (id) => set((s) => ({ stops: toggle(s.stops, id) })),
      toggleLine: (id) => set((s) => ({ lines: toggle(s.lines, id) })),
      moveStop: (id, delta) =>
        set((s) => {
          const i = s.stops.indexOf(id);
          const j = i + delta;
          if (i < 0 || j < 0 || j >= s.stops.length) return s;
          const a = [...s.stops];
          [a[i], a[j]] = [a[j], a[i]];
          return { stops: a };
        }),
    }),
    { name: 'stcp-favorites' },
  ),
);

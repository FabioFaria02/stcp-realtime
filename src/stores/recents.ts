import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Recent =
  | { kind: 'stop'; id: string }
  | { kind: 'line'; id: string }
  | { kind: 'place'; label: string; sub?: string; lat: number; lon: number };

const keyOf = (r: Recent) => (r.kind === 'place' ? `p:${r.label}` : `${r.kind}:${r.id}`);

interface RecentsState {
  items: Recent[];
  push: (r: Recent) => void;
  clear: () => void;
}

export const useRecents = create<RecentsState>()(
  persist(
    (set) => ({
      items: [],
      push: (r) => set((s) => ({ items: [r, ...s.items.filter((x) => keyOf(x) !== keyOf(r))].slice(0, 12) })),
      clear: () => set({ items: [] }),
    }),
    { name: 'stcp-recents' },
  ),
);

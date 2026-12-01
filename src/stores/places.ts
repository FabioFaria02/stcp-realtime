import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type PlaceKind = 'home' | 'work' | 'other';

export interface SavedPlace {
  id: string;
  kind: PlaceKind;
  /** nome dado pelo utilizador ("Casa", "Ginásio") */
  label: string;
  /** morada / nome do local */
  address: string;
  lat: number;
  lon: number;
}

interface PlacesState {
  places: SavedPlace[];
  save: (p: Omit<SavedPlace, 'id'> & { id?: string }) => void;
  remove: (id: string) => void;
}

export const PLACE_LABEL: Record<PlaceKind, string> = { home: 'Casa', work: 'Trabalho', other: 'Local' };

export const usePlaces = create<PlacesState>()(
  persist(
    (set) => ({
      places: [],
      save: (p) =>
        set((s) => {
          const id = p.id ?? (p.kind === 'other' ? `p${Date.now()}` : p.kind);
          return { places: [...s.places.filter((x) => x.id !== id), { ...p, id }] };
        }),
      remove: (id) => set((s) => ({ places: s.places.filter((x) => x.id !== id) })),
    }),
    { name: 'stcp-places' },
  ),
);

export const placeHref = (p: Pick<SavedPlace, 'lat' | 'lon' | 'label'>) =>
  `/plan?to=${p.lat.toFixed(6)},${p.lon.toFixed(6)}&toLabel=${encodeURIComponent(p.label)}`;

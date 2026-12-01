import { create } from 'zustand';

export type Snap = 'peek' | 'half' | 'full';

interface UiState {
  snap: Snap;
  /** altura visível do sheet em px (para o mapa compensar o padding) */
  sheetPx: number;
  desktop: boolean;
  setSnap: (s: Snap) => void;
  setSheetPx: (px: number) => void;
  setDesktop: (d: boolean) => void;
}

export const useUi = create<UiState>((set) => ({
  snap: 'half',
  sheetPx: 0,
  desktop: false,
  setSnap: (snap) => set({ snap }),
  setSheetPx: (sheetPx) => set({ sheetPx }),
  setDesktop: (desktop) => set({ desktop }),
}));

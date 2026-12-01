import { create } from 'zustand';

export interface ShapeOverlay {
  id: string;
  /** [lon, lat][] */
  coords: [number, number][];
  color: string;
  dashed?: boolean;
  width?: number;
  faded?: boolean;
}

export interface StopOverlay {
  id: string;
  lat: number;
  lon: number;
  color?: string;
  big?: boolean;
  faded?: boolean;
}

export interface PinOverlay {
  id: string;
  lat: number;
  lon: number;
  kind: 'origin' | 'destination' | 'place';
  label?: string;
}

export interface VehicleFilter {
  routes?: string[];
  tripKeys?: string[];
  all?: boolean;
}

export type CameraRequest =
  | { kind: 'fit'; points: [number, number][]; maxZoom?: number; nonce: number }
  | { kind: 'fly'; lat: number; lon: number; zoom?: number; nonce: number };

interface MapState {
  shapes: ShapeOverlay[];
  stops: StopOverlay[];
  pins: PinOverlay[];
  vehicles: VehicleFilter | null;
  follow: string | null;
  /** trip_id do veículo seleccionado no mapa (cartão de informação) */
  selected: string | null;
  camera: CameraRequest | null;
  pick: ((p: { lat: number; lon: number }) => void) | null;
  set: (p: Partial<Omit<MapState, 'set' | 'fit' | 'fly' | 'reset'>>) => void;
  fit: (points: [number, number][], maxZoom?: number) => void;
  fly: (lat: number, lon: number, zoom?: number) => void;
  reset: () => void;
}

let nonce = 0;

export const useMapStore = create<MapState>((set) => ({
  shapes: [],
  stops: [],
  pins: [],
  vehicles: null,
  follow: null,
  selected: null,
  camera: null,
  pick: null,
  set: (p) => set(p),
  fit: (points, maxZoom) => points.length && set({ camera: { kind: 'fit', points, maxZoom, nonce: ++nonce } }),
  fly: (lat, lon, zoom) => set({ camera: { kind: 'fly', lat, lon, zoom, nonce: ++nonce } }),
  reset: () => set({ shapes: [], stops: [], pins: [], vehicles: null, follow: null, pick: null, selected: null }),
}));

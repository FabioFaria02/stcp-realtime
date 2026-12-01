import { create } from 'zustand';

export interface GeoState {
  status: 'idle' | 'asking' | 'ok' | 'denied' | 'unavailable';
  lat?: number;
  lon?: number;
  accuracy?: number;
  heading?: number | null;
  start: () => void;
}

let watchId: number | null = null;

export const useGeo = create<GeoState>((set, get) => ({
  status: 'idle',
  start: () => {
    if (watchId !== null || get().status === 'denied') return;
    if (!('geolocation' in navigator)) {
      set({ status: 'unavailable' });
      return;
    }
    set({ status: get().status === 'ok' ? 'ok' : 'asking' });
    watchId = navigator.geolocation.watchPosition(
      (p) =>
        set({
          status: 'ok',
          lat: p.coords.latitude,
          lon: p.coords.longitude,
          accuracy: p.coords.accuracy,
          heading: p.coords.heading,
        }),
      (e) => {
        if (watchId !== null) navigator.geolocation.clearWatch(watchId);
        watchId = null;
        set({ status: e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable' });
      },
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 },
    );
  },
}));

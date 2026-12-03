import { useMemo } from 'react';
import { useVehicles } from '../api/realtime';
import { useRoutes, useStops, useTimetable } from '../data/static';
import { simulateVehicles, type LiveVehicle } from '../domain/simulate';
import { lisbonClock } from '../domain/serviceDay';
import { useServiceDay } from './useServiceDay';
import { useNow } from './useNow';

/** Posições simuladas do Metro (a partir do horário), actualizadas a cada 5 s. */
export function useMetroVehicles(enabled = true): LiveVehicle[] {
  const { data: tt } = useTimetable();
  const { data: stops } = useStops();
  const { data: routes } = useRoutes();
  const day = useServiceDay();
  const now = useNow(5_000);
  return useMemo(() => {
    if (!enabled || !tt || !stops || !routes || !day) return [];
    const metro = new Set(routes.list.filter((r) => r.agency === 'metro').map((r) => r.id));
    const sec = lisbonClock(new Date(now)).sec;
    return simulateVehicles(tt, stops.byId, metro, [
      { services: day.today.services, sec },
      { services: day.yesterday.services, sec: sec + 86400 },
    ]);
  }, [enabled, tt, stops, routes, day, now]);
}

/** Autocarros STCP (tempo real) + Metro (simulado). */
export function useLiveVehicles(enabled = true, opts: { metro?: boolean; bus?: boolean } = {}) {
  const bus = useVehicles(enabled && opts.bus !== false);
  const metro = useMetroVehicles(enabled && opts.metro !== false);
  const vehicles = useMemo<LiveVehicle[]>(() => [...(bus.data?.vehicles ?? []), ...metro], [bus.data, metro]);
  return { vehicles, bus };
}

import { useMemo } from 'react';
import { useRealtime } from '../api/realtime';
import { useRoutes, useStops, useTimetable } from '../data/static';
import { mergeDepartures, type Departure, type ScheduledWithDate } from '../domain/departures';
import { serviceSecondsToDate } from '../domain/serviceDay';
import { useServiceDay } from './useServiceDay';
import { useNow } from './useNow';

/** Partidas de uma paragem: tempo real + horário programado (fallback e horizonte alargado). */
export function useStopDepartures(stopId: string | undefined, opts: { horizonMin?: number; limit?: number; enabled?: boolean } = {}) {
  const horizon = (opts.horizonMin ?? 120) * 60;
  const { data: stops } = useStops();
  const agency = stopId ? stops?.byId.get(stopId)?.agency : undefined;
  // O Metro não tem tempo real público: só horário
  const rt = useRealtime(stopId, { enabled: opts.enabled !== false && agency === 'stcp' });
  const { data: tt } = useTimetable();
  const { data: routes } = useRoutes();
  const day = useServiceDay();
  const now = useNow(15_000);

  const scheduled = useMemo<ScheduledWithDate[]>(() => {
    if (!tt || !day || !stopId) return [];
    const from = day.sec - 120;
    const out: ScheduledWithDate[] = [];
    for (const d of tt.departures(stopId, day.today.services, from, from + horizon))
      out.push({ ...d, serviceYmd: day.ymd, date: serviceSecondsToDate(day.ymd, d.sec) });
    // viagens do dia de serviço anterior que passam da meia-noite (ex.: 24:30)
    for (const d of tt.departures(stopId, day.yesterday.services, from + 86400, from + 86400 + horizon))
      out.push({ ...d, serviceYmd: day.yesterdayYmd, date: serviceSecondsToDate(day.yesterdayYmd, d.sec) });
    return out;
  }, [tt, day, stopId, horizon]);

  const departures = useMemo<Departure[]>(() => {
    if (!routes) return [];
    return mergeDepartures({
      realtime: agency === 'stcp' ? rt.data?.arrivals : null,
      scheduled,
      byShort: routes.byShort,
      byId: routes.byId,
      now,
      limit: opts.limit,
    });
  }, [rt.data, scheduled, routes, now, opts.limit]);

  return {
    departures,
    realtime: rt,
    agency,
    estimated: (agency === 'metro' ? day?.today.metroEstimated : day?.today.estimated) ?? false,
    loading: (agency === 'stcp' && rt.isLoading && !rt.isError) || !tt || !routes || !stops,
  };
}

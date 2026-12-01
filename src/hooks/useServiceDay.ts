import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTimetable } from '../data/static';
import { addDays, lisbonClock, servicesForDate, type ActiveServices } from '../domain/serviceDay';
import { tripDayType } from '../domain/tripKey';
import type { DayType } from '../data/types';
import type { VehiclesOut } from '../api/realtime';
import { useNow } from './useNow';

/**
 * Tipo de dia observado em tempo real: o trip_id dos autocarros em circulação indica o horário
 * que a STCP está realmente a fazer (ex.: horário de sábado num feriado).
 */
export function inferLiveDayType(v: VehiclesOut | undefined, sec: number): DayType | null {
  if (!v || sec < 5 * 3600) return null; // de madrugada ainda circulam viagens do dia anterior
  const count: Record<string, number> = {};
  let n = 0;
  for (const x of v.vehicles) {
    const t = tripDayType(x.tripId);
    if (!t) continue;
    count[t] = (count[t] ?? 0) + 1;
    n++;
  }
  if (n < 8) return null;
  const [best, c] = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  return c / n >= 0.7 ? (best as DayType) : null;
}

export interface ServiceDay {
  ymd: string;
  sec: number;
  today: ActiveServices;
  yesterday: ActiveServices;
  yesterdayYmd: string;
}

export function useServiceDay(): ServiceDay | null {
  const { data: tt } = useTimetable();
  const qc = useQueryClient();
  const now = useNow(30_000);
  const vehicles = qc.getQueryData<VehiclesOut>(['vehicles']);
  const clock = lisbonClock(new Date(now));
  const live = inferLiveDayType(vehicles, clock.sec);
  return useMemo(() => {
    if (!tt) return null;
    const yesterdayYmd = addDays(clock.ymd, -1);
    return {
      ymd: clock.ymd,
      sec: clock.sec,
      today: servicesForDate(tt.tt, clock.ymd, live),
      yesterday: servicesForDate(tt.tt, yesterdayYmd),
      yesterdayYmd,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tt, clock.ymd, Math.floor(clock.sec / 60), live]);
}

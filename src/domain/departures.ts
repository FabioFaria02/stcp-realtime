import type { ArrivalOut } from '../../proxy/handler';
import type { RouteRec } from '../data/types';
import type { ScheduledDeparture } from '../data/timetable';
import { tripKey } from './tripKey';

export interface Departure {
  id: string;
  tripKey: string;
  tripId?: string;
  route?: RouteRec;
  short: string;
  headsign: string;
  time: Date;
  scheduled?: Date;
  live: boolean;
  /** atraso em minutos (positivo = atrasado) quando conhecido */
  delayMin: number | null;
  /** dia de serviço (yyyymmdd) — necessário para abrir a viagem */
  serviceYmd?: string;
}

export interface ScheduledWithDate extends ScheduledDeparture {
  date: Date;
  serviceYmd: string;
}

export function mergeDepartures(opts: {
  realtime?: ArrivalOut[] | null;
  scheduled: ScheduledWithDate[];
  byShort: Map<string, RouteRec>;
  byId: Map<string, RouteRec>;
  now?: number;
  limit?: number;
}): Departure[] {
  // Quando o tempo real responde, ele é a fonte de verdade para a próxima ~hora.
  // As partidas programadas só completam a lista para lá desse horizonte.
  const now = opts.now ?? Date.now();
  const out: Departure[] = [];
  const liveKeys = new Set<string>();
  const sched = new Map(opts.scheduled.map((s) => [s.row[0], s]));

  for (const a of opts.realtime ?? []) {
    const key = tripKey(a.tripId);
    const time = new Date(a.eta);
    if (time.getTime() < now - 60_000) continue;
    liveKeys.add(key);
    const s = sched.get(key);
    const route = opts.byShort.get(a.route) ?? opts.byId.get(a.route);
    out.push({
      id: `rt:${a.tripId}`,
      tripKey: key,
      tripId: a.tripId,
      route,
      short: route?.short ?? a.route,
      headsign: s?.pattern.headsign ?? a.headsign,
      time,
      scheduled: s?.date,
      live: true,
      delayMin: a.delay != null ? Math.round(a.delay) : s ? Math.round((time.getTime() - s.date.getTime()) / 60000) : null,
      serviceYmd: s?.serviceYmd,
    });
  }

  const rtOk = Array.isArray(opts.realtime);
  const lastLive = out.reduce((m, d) => Math.max(m, d.time.getTime()), 0);
  const cutoff = rtOk ? Math.max(lastLive, now + 60 * 60_000) : -Infinity;

  for (const s of opts.scheduled) {
    const key = s.row[0];
    if (s.date.getTime() <= cutoff) continue;
    if (liveKeys.has(key)) continue;
    if (s.date.getTime() < now - 30_000) continue;
    const route = opts.byId.get(s.pattern.route);
    // evitar duplicados quando a chave não bate certo: mesma linha e hora muito próxima de uma entrada ao vivo
    const dup = out.some((d) => d.live && d.short === route?.short && Math.abs(d.time.getTime() - s.date.getTime()) < 3 * 60_000);
    if (dup) continue;
    out.push({
      id: `sc:${key}:${s.serviceYmd}`,
      tripKey: key,
      route,
      short: route?.short ?? s.pattern.route,
      headsign: s.pattern.headsign,
      time: s.date,
      scheduled: s.date,
      live: false,
      delayMin: null,
      serviceYmd: s.serviceYmd,
    });
  }

  out.sort((a, b) => a.time.getTime() - b.time.getTime());
  return opts.limit ? out.slice(0, opts.limit) : out;
}

/** Agrupa partidas por linha + destino (vista compacta estilo "Transit"). */
export function groupByLine(deps: Departure[]): { key: string; first: Departure; next: Departure[] }[] {
  const groups = new Map<string, Departure[]>();
  for (const d of deps) {
    const k = `${d.short}|${d.headsign}`;
    const g = groups.get(k);
    if (g) g.push(d);
    else groups.set(k, [d]);
  }
  return [...groups.entries()]
    .map(([key, l]) => ({ key, first: l[0], next: l.slice(1, 3) }))
    .sort((a, b) => a.first.time.getTime() - b.first.time.getTime());
}

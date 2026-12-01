/**
 * Planeador de viagens com RAPTOR (Round-bAsed Public Transit Optimized Router, Delling et al.).
 * Trabalha sobre os padrões GTFS compactos: cada padrão é uma "route" RAPTOR com viagens ordenadas.
 */
import type { TimetableIndex } from '../data/timetable';
import type { StopRec } from '../data/types';
import { GridIndex, fastDistance } from '../domain/geo';

const WALK_SPEED = 1.25; // m/s (≈4,5 km/h)
const DETOUR = 1.3; // ruas reais vs linha recta
const TRANSFER_SLACK = 60; // s mínimos para mudar de autocarro
const INF = Number.MAX_SAFE_INTEGER;

export const walkSeconds = (meters: number) => Math.round((meters * DETOUR) / WALK_SPEED);

interface RRoute {
  pi: number;
  stops: Int32Array;
  /** tempos por viagem: trips[t][i] = segundos na paragem i */
  trips: Int32Array[];
  keys: string[];
}

export interface Network {
  stops: StopRec[];
  stopIdx: Map<string, number>;
  routes: RRoute[];
  stopRoutes: [number, number][][];
  transfers: [number, number, number][][]; // [toStop, seconds, meters]
  grid: GridIndex<StopRec & { i: number }>;
}

export function buildNetwork(tt: TimetableIndex, stops: StopRec[], services: number[]): Network {
  const stopIdx = new Map(stops.map((s, i) => [s.id, i]));
  const svc = new Set(services);
  const routes: RRoute[] = [];
  tt.tt.patterns.forEach((p, pi) => {
    const rows = tt.tripsByPattern[pi].filter((r) => svc.has(r[1]));
    if (!rows.length) return;
    const sIdx = p.stops.map((s) => stopIdx.get(s) ?? -1);
    if (sIdx.some((x) => x < 0)) return;
    routes.push({
      pi,
      stops: Int32Array.from(sIdx),
      trips: rows.map((r) => Int32Array.from(tt.times(r))),
      keys: rows.map((r) => r[0]),
    });
  });
  const stopRoutes: [number, number][][] = stops.map(() => []);
  routes.forEach((r, ri) => r.stops.forEach((s, i) => stopRoutes[s].push([ri, i])));

  const indexed = stops.map((s, i) => ({ ...s, i }));
  const grid = new GridIndex(indexed);
  const transfers: [number, number, number][][] = stops.map((s, i) =>
    grid
      .near(s.lat, s.lon, 400)
      .filter((n) => n.item.i !== i)
      .map((n) => [n.item.i, walkSeconds(n.dist), Math.round(n.dist)] as [number, number, number]),
  );
  return { stops, stopIdx, routes, stopRoutes, transfers, grid };
}

export interface Place {
  lat: number;
  lon: number;
  name: string;
}

export type Leg =
  | { kind: 'walk'; from: Place; to: Place; start: number; end: number; meters: number; fromStop?: string; toStop?: string }
  | {
      kind: 'bus';
      route: string;
      pi: number;
      tripKey: string;
      headsign: string;
      fromStop: string;
      toStop: string;
      fromIdx: number;
      toIdx: number;
      start: number;
      end: number;
      stops: string[];
    };

export interface Itinerary {
  legs: Leg[];
  start: number;
  end: number;
  transfers: number;
  walkMeters: number;
}

type Parent =
  | { t: 'access'; meters: number }
  | { t: 'trip'; route: number; trip: number; from: number; fromPos: number; toPos: number }
  | { t: 'walk'; from: number; meters: number };

interface QueryOpts {
  maxRounds?: number;
  accessRadius?: number;
}

function raptorOnce(net: Network, from: Place, to: Place, dep: number, opts: QueryOpts = {}): Itinerary[] {
  const K = opts.maxRounds ?? 4;
  const radius = opts.accessRadius ?? 900;
  const n = net.stops.length;
  const arr: Float64Array[] = [];
  const par: (Parent | undefined)[][] = [];
  const best = new Float64Array(n).fill(INF);

  const egress = new Map<number, { sec: number; meters: number }>();
  for (const e of net.grid.near(to.lat, to.lon, radius)) egress.set(e.item.i, { sec: walkSeconds(e.dist), meters: Math.round(e.dist) });

  arr[0] = new Float64Array(n).fill(INF);
  par[0] = new Array(n);
  let marked = new Set<number>();
  for (const a of net.grid.near(from.lat, from.lon, radius)) {
    const t = dep + walkSeconds(a.dist);
    arr[0][a.item.i] = t;
    best[a.item.i] = t;
    par[0][a.item.i] = { t: 'access', meters: Math.round(a.dist) };
    marked.add(a.item.i);
  }

  let bestTarget = INF;
  const results: { k: number; stop: number; arrival: number }[] = [];

  for (let k = 1; k <= K && marked.size; k++) {
    arr[k] = Float64Array.from(arr[k - 1]);
    par[k] = new Array(n);
    // rotas a percorrer, a partir da primeira paragem marcada
    const Q = new Map<number, number>();
    for (const p of marked) for (const [r, i] of net.stopRoutes[p]) if (!Q.has(r) || i < Q.get(r)!) Q.set(r, i);
    const newly = new Set<number>();

    for (const [ri, startPos] of Q) {
      const route = net.routes[ri];
      let trip = -1;
      let boardStop = -1;
      let boardPos = -1;
      for (let i = startPos; i < route.stops.length; i++) {
        const s = route.stops[i];
        if (trip >= 0) {
          const t = route.trips[trip][i];
          if (t < Math.min(best[s], bestTarget)) {
            arr[k][s] = t;
            best[s] = t;
            par[k][s] = { t: 'trip', route: ri, trip, from: boardStop, fromPos: boardPos, toPos: i };
            newly.add(s);
          }
        }
        // podemos apanhar uma viagem mais cedo nesta paragem?
        const ready = arr[k - 1][s] + (k > 1 && par[k - 1][s]?.t === 'trip' ? TRANSFER_SLACK : 0);
        if (ready < INF && (trip < 0 || ready <= route.trips[trip][i])) {
          // procura binária pela primeira viagem que parte depois de `ready`
          let lo = 0;
          let hi = route.trips.length - 1;
          let found = -1;
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if (route.trips[mid][i] >= ready) {
              found = mid;
              hi = mid - 1;
            } else lo = mid + 1;
          }
          if (found >= 0 && (trip < 0 || found < trip || route.trips[found][i] < route.trips[trip][i])) {
            trip = found;
            boardStop = s;
            boardPos = i;
          }
        }
      }
    }

    // transbordos a pé
    for (const p of [...newly]) {
      for (const [q, w, m] of net.transfers[p]) {
        const t = arr[k][p] + w;
        if (t < Math.min(best[q], bestTarget) && t < arr[k][q]) {
          arr[k][q] = t;
          best[q] = t;
          par[k][q] = { t: 'walk', from: p, meters: m };
          newly.add(q);
        }
      }
    }

    // melhor chegada ao destino nesta ronda
    let roundBest = INF;
    let roundStop = -1;
    for (const [s, e] of egress) {
      if (!par[k][s] && arr[k][s] === arr[k - 1][s]) continue; // não melhorou nesta ronda
      const t = arr[k][s] + e.sec;
      if (t < roundBest) {
        roundBest = t;
        roundStop = s;
      }
    }
    if (roundStop >= 0 && roundBest < bestTarget) {
      bestTarget = roundBest;
      results.push({ k, stop: roundStop, arrival: roundBest });
    }
    marked = newly;
  }

  return results.map((r) => reconstruct(net, par, arr, r.k, r.stop, from, to, dep, egress.get(r.stop)!)).filter((x): x is Itinerary => !!x);
}

function reconstruct(
  net: Network,
  par: (Parent | undefined)[][],
  arr: Float64Array[],
  K: number,
  target: number,
  from: Place,
  to: Place,
  dep: number,
  egress: { sec: number; meters: number },
): Itinerary | null {
  const legs: Leg[] = [];
  const S = net.stops;
  const place = (i: number): Place => ({ lat: S[i].lat, lon: S[i].lon, name: S[i].name });
  const tt = { routes: net.routes };
  let s = target;
  let k = K;
  legs.unshift({ kind: 'walk', from: place(target), to, start: arr[K][target], end: arr[K][target] + egress.sec, meters: egress.meters, fromStop: S[target].id });
  let guard = 0;
  while (k >= 0 && guard++ < 50) {
    // procurar o rótulo efectivo desta paragem (pode vir de uma ronda anterior)
    let p = par[k][s];
    while (!p && k > 0) p = par[--k][s];
    if (!p) return null;
    if (p.t === 'access') {
      legs.unshift({ kind: 'walk', from, to: place(s), start: dep, end: arr[0][s], meters: p.meters, toStop: S[s].id });
      break;
    }
    if (p.t === 'walk') {
      legs.unshift({ kind: 'walk', from: place(p.from), to: place(s), start: arr[k][p.from], end: arr[k][s], meters: p.meters, fromStop: S[p.from].id, toStop: S[s].id });
      s = p.from;
      continue;
    }
    const r = tt.routes[p.route];
    const times = r.trips[p.trip];
    legs.unshift({
      kind: 'bus',
      route: '',
      pi: r.pi,
      tripKey: r.keys[p.trip],
      headsign: '',
      fromStop: S[p.from].id,
      toStop: S[s].id,
      fromIdx: p.fromPos,
      toIdx: p.toPos,
      start: times[p.fromPos],
      end: times[p.toPos],
      stops: Array.from(r.stops.slice(p.fromPos, p.toPos + 1)).map((i) => S[i].id),
    });
    s = p.from;
    k--;
  }
  const clean = legs.filter((l) => l.kind === 'bus' || l.meters > 15 || l.end - l.start > 30);
  const buses = clean.filter((l) => l.kind === 'bus');
  if (!buses.length) return null;
  // Ajustar a caminhada inicial para chegar mesmo a tempo do primeiro autocarro
  const first = clean[0];
  if (first.kind === 'walk' && clean[1]?.kind === 'bus') {
    const dur = first.end - first.start;
    first.end = clean[1].start - 60;
    first.start = first.end - dur;
  }
  return {
    legs: clean,
    start: clean[0].start,
    end: clean[clean.length - 1].end,
    transfers: buses.length - 1,
    walkMeters: clean.reduce((a, l) => a + (l.kind === 'walk' ? l.meters : 0), 0),
  };
}

/** Várias alternativas: corre o RAPTOR a partir de horas de partida sucessivas e junta os melhores. */
export function plan(net: Network, from: Place, to: Place, dep: number, count = 5): Itinerary[] {
  const seen = new Map<string, Itinerary>();
  let t = dep;
  for (let iter = 0; iter < 8 && seen.size < count; iter++) {
    const res = raptorOnce(net, from, to, t);
    if (!res.length) break;
    let nextDep = INF;
    for (const it of res) {
      const sig = it.legs.map((l) => (l.kind === 'bus' ? `${l.tripKey}:${l.fromStop}>${l.toStop}` : 'w')).join('|');
      if (!seen.has(sig)) seen.set(sig, it);
      const fb = it.legs.find((l) => l.kind === 'bus');
      if (fb) nextDep = Math.min(nextDep, fb.start - (it.legs[0].kind === 'walk' ? it.legs[0].end - it.legs[0].start : 0) + 60);
    }
    if (nextDep === INF || nextDep <= t) break;
    t = nextDep;
  }
  const list = [...seen.values()];
  // remover alternativas dominadas (chega mais tarde, com mais transbordos e mais caminhada)
  const filtered = list.filter(
    (a) => !list.some((b) => b !== a && b.start >= a.start && b.end <= a.end && b.transfers <= a.transfers && (b.end < a.end || b.start > a.start || b.transfers < a.transfers)),
  );
  return filtered.sort((a, b) => a.end - b.end || a.transfers - b.transfers).slice(0, count);
}

export function directWalk(from: Place, to: Place, dep: number): Itinerary | null {
  const m = fastDistance(from.lat, from.lon, to.lat, to.lon);
  if (m > 2500) return null;
  const sec = walkSeconds(m);
  return { legs: [{ kind: 'walk', from, to, start: dep, end: dep + sec, meters: Math.round(m * DETOUR) }], start: dep, end: dep + sec, transfers: 0, walkMeters: Math.round(m * DETOUR) };
}

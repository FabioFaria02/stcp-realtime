import { useQuery } from '@tanstack/react-query';
import polyline from '@mapbox/polyline';
import { DATA_URL, DATA_VERSION } from '../lib/config';
import { GridIndex } from '../domain/geo';
import { StopSearch } from './search';
import { TimetableIndex } from './timetable';
import type { FeedMeta, RouteRec, RoutesFile, ShapesFile, StopRec, StopsFile, TimetableFile } from './types';

async function loadJson<T>(name: string): Promise<T> {
  const r = await fetch(`${DATA_URL}/${name}?v=${DATA_VERSION}`);
  if (!r.ok) throw new Error(`Falha a carregar ${name} (${r.status})`);
  return r.json() as Promise<T>;
}

export interface StopsData {
  meta: FeedMeta;
  list: StopRec[];
  byId: Map<string, StopRec>;
  grid: GridIndex<StopRec>;
  search: StopSearch;
}

export interface RoutesData {
  list: RouteRec[];
  byId: Map<string, RouteRec>;
  /** route_short_name -> route (o tempo real usa o nome curto, ex. "ZC") */
  byShort: Map<string, RouteRec>;
}

const STATIC = { staleTime: Infinity, gcTime: Infinity, retry: 2 } as const;

export function useStops() {
  return useQuery({
    queryKey: ['static', 'stops'],
    queryFn: async (): Promise<StopsData> => {
      const f = await loadJson<StopsFile>('stops.json');
      return {
        meta: f.meta,
        list: f.stops,
        byId: new Map(f.stops.map((s) => [s.id, s])),
        grid: new GridIndex(f.stops),
        search: new StopSearch(f.stops),
      };
    },
    ...STATIC,
  });
}

export function useRoutes() {
  return useQuery({
    queryKey: ['static', 'routes'],
    queryFn: async (): Promise<RoutesData> => {
      const f = await loadJson<RoutesFile>('routes.json');
      return {
        list: f.routes,
        byId: new Map(f.routes.map((r) => [r.id, r])),
        byShort: new Map(f.routes.filter((r) => r.agency === 'stcp').map((r) => [r.short, r])),
      };
    },
    ...STATIC,
  });
}

export type DecodedShapes = Map<string, [number, number][]>;

export function useShapes() {
  return useQuery({
    queryKey: ['static', 'shapes'],
    queryFn: async (): Promise<DecodedShapes> => {
      const f = await loadJson<ShapesFile>('shapes.json');
      return new Map(Object.entries(f).map(([k, v]) => [k, polyline.decode(v, 5) as [number, number][]]));
    },
    ...STATIC,
  });
}

export function useTimetable() {
  return useQuery({
    queryKey: ['static', 'timetable'],
    queryFn: async () => new TimetableIndex(await loadJson<TimetableFile>('timetable.json')),
    ...STATIC,
  });
}

/** Resolve uma linha por id GTFS ou nome curto. */
export function routeOf(routes: RoutesData | undefined, idOrShort: string): RouteRec | undefined {
  return routes?.byId.get(idOrShort) ?? routes?.byShort.get(idOrShort);
}

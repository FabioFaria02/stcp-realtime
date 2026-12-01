/// <reference lib="webworker" />
import { TimetableIndex } from '../data/timetable';
import type { StopsFile, TimetableFile, DayType } from '../data/types';
import { servicesForDate } from '../domain/serviceDay';
import { buildNetwork, directWalk, plan, type Itinerary, type Network, type Place } from './raptor';

export interface PlanRequest {
  id: number;
  dataUrl: string;
  version: string;
  from: Place;
  to: Place;
  ymd: string;
  dep: number;
  dayType?: DayType | null;
}

export interface PlanResponse {
  id: number;
  itineraries: Itinerary[];
  walk: Itinerary | null;
  estimated: boolean;
  error?: string;
}

let data: Promise<{ tt: TimetableIndex; stops: StopsFile }> | null = null;
const nets = new Map<string, Network>();

function load(dataUrl: string, version: string) {
  data ??= Promise.all([
    fetch(`${dataUrl}/timetable.json?v=${version}`).then((r) => r.json() as Promise<TimetableFile>),
    fetch(`${dataUrl}/stops.json?v=${version}`).then((r) => r.json() as Promise<StopsFile>),
  ]).then(([t, stops]) => ({ tt: new TimetableIndex(t), stops }));
  data.catch(() => (data = null));
  return data;
}

self.onmessage = async (e: MessageEvent<PlanRequest>) => {
  const req = e.data;
  try {
    const { tt, stops } = await load(req.dataUrl, req.version);
    const svc = servicesForDate(tt.tt, req.ymd, req.dayType);
    const key = svc.services.join(',');
    let net = nets.get(key);
    if (!net) {
      net = buildNetwork(tt, stops.stops, svc.services);
      nets.set(key, net);
    }
    const its = plan(net, req.from, req.to, req.dep);
    for (const it of its)
      for (const l of it.legs)
        if (l.kind === 'bus') {
          const p = tt.tt.patterns[l.pi];
          l.route = p.route;
          l.headsign = p.headsign;
        }
    const res: PlanResponse = { id: req.id, itineraries: its, walk: directWalk(req.from, req.to, req.dep), estimated: svc.estimated };
    self.postMessage(res);
  } catch (err) {
    self.postMessage({ id: req.id, itineraries: [], walk: null, estimated: false, error: (err as Error).message } satisfies PlanResponse);
  }
};

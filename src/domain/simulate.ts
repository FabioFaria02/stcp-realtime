import type { TimetableIndex } from '../data/timetable';
import type { StopRec } from '../data/types';
import type { VehicleOut } from '../../proxy/handler';

export type LiveVehicle = VehicleOut & { simulated?: boolean };

function bearing(a: StopRec, b: StopRec): number {
  const y = Math.sin(((b.lon - a.lon) * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180);
  const x =
    Math.cos((a.lat * Math.PI) / 180) * Math.sin((b.lat * Math.PI) / 180) -
    Math.sin((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.cos(((b.lon - a.lon) * Math.PI) / 180);
  return (Math.atan2(y, x) * 180) / Math.PI + 360;
}

/**
 * Posições "simuladas" a partir do horário: para cada viagem em curso, interpola entre as duas
 * estações onde devia estar agora. Usado para o Metro, que não publica tempo real.
 */
export function simulateVehicles(
  tt: TimetableIndex,
  stops: Map<string, StopRec>,
  routes: Set<string>,
  runs: { services: number[]; sec: number }[],
): LiveVehicle[] {
  const out: LiveVehicle[] = [];
  tt.tt.patterns.forEach((p, pi) => {
    if (!routes.has(p.route)) return;
    for (const { services, sec } of runs) {
      const svc = new Set(services);
      for (const row of tt.tripsByPattern[pi]) {
        if (!svc.has(row[1])) continue;
        if (row[4] > sec) break;
        const cum = tt.cum[pi][row[3]];
        if (row[4] + cum[cum.length - 1] < sec) continue;
        let i = 0;
        while (i < cum.length - 2 && row[4] + cum[i + 1] <= sec) i++;
        const a = stops.get(p.stops[i]);
        const b = stops.get(p.stops[i + 1]);
        if (!a || !b) continue;
        const t0 = row[4] + cum[i];
        const t1 = row[4] + cum[i + 1];
        // parado na estação ~30 s, depois em movimento
        const f = t1 > t0 ? Math.max(0, Math.min(1, (sec - t0 - 20) / Math.max(1, t1 - t0 - 20))) : 0;
        out.push({
          tripId: row[0],
          route: p.route,
          dir: p.dir,
          lat: a.lat + (b.lat - a.lat) * f,
          lon: a.lon + (b.lon - a.lon) * f,
          bearing: Math.round(bearing(a, b) % 360),
          fleet: null,
          speed: null,
          ts: null,
          simulated: true,
        });
      }
    }
  });
  return out;
}

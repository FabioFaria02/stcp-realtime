import type { Pattern, TimetableFile, TripRow } from './types';

export interface StopVisit {
  pi: number;
  idx: number;
}

export interface ScheduledDeparture {
  row: TripRow;
  pattern: Pattern;
  /** índice da paragem no padrão */
  idx: number;
  /** segundos desde a meia-noite do dia de serviço */
  sec: number;
  /** true se for a última paragem (chegada, não partida) */
  last: boolean;
}

/** Índices sobre o horário GTFS compacto para consultas rápidas. */
export class TimetableIndex {
  readonly patternsByStop = new Map<string, StopVisit[]>();
  readonly tripsByPattern: TripRow[][];
  /** cum[pi][fi][k] = segundos desde o início da viagem até à paragem k */
  readonly cum: number[][][];
  readonly tripsByKey = new Map<string, TripRow[]>();

  constructor(readonly tt: TimetableFile) {
    this.tripsByPattern = tt.patterns.map(() => []);
    this.cum = tt.patterns.map((p) =>
      p.profiles.map((deltas) => {
        const out = new Array<number>(deltas.length);
        let acc = 0;
        for (let k = 0; k < deltas.length; k++) out[k] = acc += deltas[k];
        return out;
      }),
    );
    tt.patterns.forEach((p, pi) =>
      p.stops.forEach((s, idx) => {
        const l = this.patternsByStop.get(s);
        if (l) l.push({ pi, idx });
        else this.patternsByStop.set(s, [{ pi, idx }]);
      }),
    );
    for (const r of tt.trips) {
      this.tripsByPattern[r[2]].push(r);
      const l = this.tripsByKey.get(r[0]);
      if (l) l.push(r);
      else this.tripsByKey.set(r[0], [r]);
    }
    for (const l of this.tripsByPattern) l.sort((a, b) => a[4] - b[4]);
  }

  pattern(row: TripRow): Pattern {
    return this.tt.patterns[row[2]];
  }

  timeAt(row: TripRow, idx: number): number {
    return row[4] + this.cum[row[2]][row[3]][idx];
  }

  times(row: TripRow): number[] {
    return this.cum[row[2]][row[3]].map((c) => row[4] + c);
  }

  findTrip(key: string, services?: number[]): TripRow | undefined {
    const l = this.tripsByKey.get(key);
    if (!l) return undefined;
    if (services) {
      const hit = l.find((r) => services.includes(r[1]));
      if (hit) return hit;
    }
    return l[0];
  }

  /** Partidas programadas numa paragem entre [fromSec, toSec] (segundos do dia de serviço). */
  departures(stopId: string, services: number[], fromSec: number, toSec: number, opts: { includeLast?: boolean } = {}): ScheduledDeparture[] {
    const out: ScheduledDeparture[] = [];
    const svc = new Set(services);
    const visits = this.patternsByStop.get(stopId) ?? [];
    // Paragem terminal (só chegadas): mostrar as chegadas em vez de nada
    const includeLast = opts.includeLast || visits.every(({ pi, idx }) => idx === this.tt.patterns[pi].stops.length - 1);
    for (const { pi, idx } of visits) {
      const pattern = this.tt.patterns[pi];
      const last = idx === pattern.stops.length - 1;
      if (last && !includeLast) continue;
      for (const row of this.tripsByPattern[pi]) {
        if (!svc.has(row[1])) continue;
        if (row[4] > toSec) break;
        const sec = row[4] + this.cum[pi][row[3]][idx];
        if (sec >= fromSec && sec <= toSec) out.push({ row, pattern, idx, sec, last });
      }
    }
    return out.sort((a, b) => a.sec - b.sec);
  }

  /** Linhas (route ids) com partidas nesta paragem num conjunto de serviços. */
  routesAtStop(stopId: string): string[] {
    return [...new Set((this.patternsByStop.get(stopId) ?? []).map((v) => this.tt.patterns[v.pi].route))];
  }
}
